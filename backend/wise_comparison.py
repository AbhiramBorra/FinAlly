"""Typed, resilient Wise Comparison API client and quote normalizer."""

from __future__ import annotations

import math
import os
import re
from datetime import datetime, timezone
from typing import Final

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError

WISE_COMPARISON_PATH: Final = "/v4/comparisons"
DEFAULT_WISE_BASE_URL: Final = "https://api.wise.com"
DEFAULT_TIMEOUT_SECONDS: Final = 8.0


class WiseDuration(BaseModel):
    """ISO-8601 duration range supplied by Wise."""

    model_config = ConfigDict(extra="ignore")

    minimum: str | None = Field(default=None, alias="min")
    maximum: str | None = Field(default=None, alias="max")


class WiseDeliveryEstimation(BaseModel):
    """Raw delivery estimate from a provider quote."""

    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    duration: WiseDuration | None = None
    provider_gives_estimate: bool = Field(
        default=False,
        alias="providerGivesEstimate",
    )


class WiseQuote(BaseModel):
    """Fields used from one Wise comparison quote."""

    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    date_collected: datetime = Field(alias="dateCollected")
    delivery_estimation: WiseDeliveryEstimation = Field(
        alias="deliveryEstimation",
    )
    fee: float = Field(ge=0)
    is_considered_mid_market_rate: bool = Field(
        default=False,
        alias="isConsideredMidMarketRate",
    )
    markup: float = Field(default=0, ge=0)
    rate: float = Field(gt=0)
    received_amount: float = Field(alias="receivedAmount", ge=0)
    source_country: str | None = Field(default=None, alias="sourceCountry")
    target_country: str | None = Field(default=None, alias="targetCountry")


class WiseProvider(BaseModel):
    """Raw provider and its route-specific quotes."""

    model_config = ConfigDict(extra="ignore")

    provider_id: int = Field(alias="id")
    alias: str
    name: str
    provider_type: str = Field(alias="type")
    quotes: list[WiseQuote] = Field(default_factory=list)


class WiseComparisonPayload(BaseModel):
    """Top-level response from Wise Comparison API v4."""

    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    amount: float = Field(gt=0)
    amount_type: str = Field(alias="amountType")
    source_currency: str = Field(alias="sourceCurrency")
    target_currency: str = Field(alias="targetCurrency")
    providers: list[WiseProvider] = Field(default_factory=list)


class FeeBreakdown(BaseModel):
    """Fee fields shown to the user without inventing a tax amount."""

    service_fee: float
    tax_amount: float | None
    total_fee: float
    tax_disclosure: str


class ProviderComparison(BaseModel):
    """Normalized provider result returned by Landing's API."""

    rank: int = 0
    provider_id: str
    provider_name: str
    provider_type: str
    exchange_rate: float
    markup_percent: float
    fee: FeeBreakdown
    final_payout: float
    estimated_delivery_time: str
    estimated_delivery_hours: int | None
    data_collected_at: datetime
    source_country: str | None
    target_country: str | None
    is_mid_market_rate: bool


class ComparisonResponse(BaseModel):
    """Stable API response consumed by the Next.js dashboard."""

    source_currency: str
    target_currency: str
    send_amount: float
    mid_market_rate: float | None
    fetched_at: datetime
    source: str = "wise_comparison_v4"
    providers: list[ProviderComparison]


class WiseComparisonError(RuntimeError):
    """A safe integration error that never contains credentials or payloads."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


_DURATION_PATTERN = re.compile(
    r"^P(?:(?P<days>\d+(?:\.\d+)?)D)?"
    r"(?:T(?:(?P<hours>\d+(?:\.\d+)?)H)?"
    r"(?:(?P<minutes>\d+(?:\.\d+)?)M)?"
    r"(?:(?P<seconds>\d+(?:\.\d+)?)S)?)?$"
)


def _duration_hours(value: str | None) -> int | None:
    if value is None:
        return None

    match = _DURATION_PATTERN.fullmatch(value)
    if match is None:
        return None

    days = float(match.group("days") or 0)
    hours = float(match.group("hours") or 0)
    minutes = float(match.group("minutes") or 0)
    seconds = float(match.group("seconds") or 0)
    total_hours = days * 24 + hours + minutes / 60 + seconds / 3600
    return max(1, math.ceil(total_hours))


def _human_duration(hours: int) -> str:
    if hours <= 1:
        return "Within 1 hour"
    if hours < 24:
        return f"Within {hours} hours"

    days = math.ceil(hours / 24)
    unit = "day" if days == 1 else "days"
    return f"Within {days} {unit}"


def _delivery_summary(
    estimate: WiseDeliveryEstimation,
) -> tuple[str, int | None]:
    if not estimate.provider_gives_estimate:
        return "Provider did not supply an estimate", None
    if estimate.duration is None:
        return "Estimate unavailable", None

    minimum = _duration_hours(estimate.duration.minimum)
    maximum = _duration_hours(estimate.duration.maximum)
    conservative_hours = maximum or minimum
    if conservative_hours is None:
        return "Estimate unavailable", None
    if minimum is not None and maximum is not None and minimum != maximum:
        return (
            f"{_human_duration(minimum).removeprefix('Within ')} to "
            f"{_human_duration(maximum).removeprefix('Within ')}",
            conservative_hours,
        )
    return _human_duration(conservative_hours), conservative_hours


def _tax_disclosure(target_currency: str) -> str:
    if target_currency == "BRL":
        return (
            "Wise Comparison API does not itemize Brazil's IOF tax in v4 "
            "comparison results; tax is unknown, not zero."
        )
    return (
        "Wise Comparison API v4 does not itemize taxes; tax is unknown, "
        "not zero."
    )


def normalize_comparison(
    payload: WiseComparisonPayload,
) -> ComparisonResponse:
    """Select one best quote per provider and rank by recipient outcome."""

    providers: list[ProviderComparison] = []
    tax_disclosure = _tax_disclosure(payload.target_currency)

    for provider in payload.providers:
        candidates: list[ProviderComparison] = []
        for quote in provider.quotes:
            delivery_label, delivery_hours = _delivery_summary(
                quote.delivery_estimation
            )
            candidates.append(
                ProviderComparison(
                    provider_id=str(provider.provider_id),
                    provider_name=provider.name,
                    provider_type=provider.provider_type,
                    exchange_rate=quote.rate,
                    markup_percent=quote.markup,
                    fee=FeeBreakdown(
                        service_fee=quote.fee,
                        tax_amount=None,
                        total_fee=quote.fee,
                        tax_disclosure=tax_disclosure,
                    ),
                    final_payout=quote.received_amount,
                    estimated_delivery_time=delivery_label,
                    estimated_delivery_hours=delivery_hours,
                    data_collected_at=quote.date_collected,
                    source_country=quote.source_country,
                    target_country=quote.target_country,
                    is_mid_market_rate=(
                        quote.is_considered_mid_market_rate
                    ),
                )
            )

        if candidates:
            candidates.sort(
                key=lambda item: (
                    -item.final_payout,
                    item.fee.total_fee,
                    item.provider_name.casefold(),
                )
            )
            providers.append(candidates[0])

    providers.sort(
        key=lambda item: (
            -item.final_payout,
            item.fee.total_fee,
            item.provider_name.casefold(),
        )
    )
    for rank, provider in enumerate(providers, start=1):
        provider.rank = rank

    mid_market_quotes = [
        provider.exchange_rate
        for provider in providers
        if provider.is_mid_market_rate
    ]
    mid_market_rate = max(mid_market_quotes, default=None)

    return ComparisonResponse(
        source_currency=payload.source_currency,
        target_currency=payload.target_currency,
        send_amount=payload.amount,
        mid_market_rate=mid_market_rate,
        fetched_at=datetime.now(timezone.utc),
        providers=providers,
    )


class WiseComparisonClient:
    """Async HTTP client for Wise Comparison API v4."""

    def __init__(
        self,
        client: httpx.AsyncClient,
        base_url: str | None = None,
    ) -> None:
        configured_url = base_url or os.getenv(
            "WISE_API_BASE_URL",
            DEFAULT_WISE_BASE_URL,
        )
        self._client = client
        self._base_url = configured_url.rstrip("/")

    async def compare(
        self,
        source_currency: str,
        target_currency: str,
        send_amount: float,
    ) -> ComparisonResponse:
        url = f"{self._base_url}{WISE_COMPARISON_PATH}"
        headers = {"Accept": "application/json"}
        token = os.getenv("WISE_API_TOKEN", "").strip()
        if token:
            headers["Authorization"] = f"Bearer {token}"

        try:
            response = await self._client.get(
                url,
                params={
                    "sourceCurrency": source_currency,
                    "targetCurrency": target_currency,
                    "sendAmount": send_amount,
                    "includeWise": "true",
                },
                headers=headers,
                timeout=DEFAULT_TIMEOUT_SECONDS,
            )
            response.raise_for_status()
            payload = WiseComparisonPayload.model_validate(response.json())
        except httpx.TimeoutException as exc:
            raise WiseComparisonError(
                "Wise comparison timed out. Please try again shortly.",
                status_code=504,
            ) from exc
        except httpx.HTTPStatusError as exc:
            status_code = 503 if exc.response.status_code == 429 else 502
            raise WiseComparisonError(
                "Wise comparison is temporarily unavailable.",
                status_code=status_code,
            ) from exc
        except httpx.HTTPError as exc:
            raise WiseComparisonError(
                "Could not reach Wise comparison. Please try again shortly."
            ) from exc
        except (ValueError, ValidationError) as exc:
            raise WiseComparisonError(
                "Wise returned an unexpected comparison response."
            ) from exc

        comparison = normalize_comparison(payload)
        if not comparison.providers:
            raise WiseComparisonError(
                "No providers are available for this currency route.",
                status_code=404,
            )
        return comparison
