"""Contract tests for Wise comparison parsing, ranking, and failures."""

from __future__ import annotations

import httpx
import pytest

from backend.main import app, get_wise_client
from backend.wise_comparison import (
    WiseComparisonClient,
    WiseComparisonError,
)


def _payload() -> dict[str, object]:
    return {
        "amount": 1_000,
        "amountType": "SEND",
        "sourceCurrency": "USD",
        "targetCurrency": "INR",
        "providers": [
            {
                "id": 39,
                "alias": "wise",
                "name": "Wise",
                "type": "moneyTransferProvider",
                "quotes": [
                    {
                        "dateCollected": "2026-08-15T09:33:46Z",
                        "deliveryEstimation": {
                            "duration": {
                                "min": "PT1H",
                                "max": "PT2H",
                            },
                            "providerGivesEstimate": True,
                        },
                        "fee": 8.50,
                        "isConsideredMidMarketRate": True,
                        "markup": 0,
                        "rate": 87.10,
                        "receivedAmount": 86_359.15,
                        "sourceCountry": "US",
                        "targetCountry": "IN",
                    }
                ],
            },
            {
                "id": 104,
                "alias": "example",
                "name": "Example Transfer",
                "type": "moneyTransferProvider",
                "quotes": [
                    {
                        "dateCollected": "2026-08-15T09:00:00Z",
                        "deliveryEstimation": {
                            "duration": None,
                            "providerGivesEstimate": False,
                        },
                        "fee": 0,
                        "isConsideredMidMarketRate": False,
                        "markup": 1.2,
                        "rate": 86.50,
                        "receivedAmount": 86_500,
                        "sourceCountry": "US",
                        "targetCountry": "IN",
                    }
                ],
            },
        ],
    }


@pytest.mark.asyncio
async def test_comparison_is_ranked_by_payout_then_fee() -> None:
    async def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.params["sourceCurrency"] == "USD"
        assert request.url.params["targetCurrency"] == "INR"
        assert request.url.params["sendAmount"] == "1000"
        assert request.url.params["includeWise"] == "true"
        return httpx.Response(200, json=_payload())

    transport = httpx.MockTransport(handler)
    async with httpx.AsyncClient(transport=transport) as http_client:
        client = WiseComparisonClient(
            http_client,
            base_url="https://wise.test",
        )
        comparison = await client.compare("USD", "INR", 1_000)

    assert [item.provider_name for item in comparison.providers] == [
        "Example Transfer",
        "Wise",
    ]
    assert comparison.providers[0].rank == 1
    assert comparison.providers[0].fee.service_fee == 0
    assert comparison.providers[0].fee.tax_amount is None
    assert "unknown, not zero" in (
        comparison.providers[0].fee.tax_disclosure
    )
    assert comparison.providers[1].estimated_delivery_hours == 2
    assert comparison.mid_market_rate == 87.10


@pytest.mark.asyncio
async def test_http_failure_becomes_clean_service_error() -> None:
    async def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(503, json={"error": "upstream failure"})

    transport = httpx.MockTransport(handler)
    async with httpx.AsyncClient(transport=transport) as http_client:
        client = WiseComparisonClient(
            http_client,
            base_url="https://wise.test",
        )
        with pytest.raises(WiseComparisonError) as error:
            await client.compare("USD", "INR", 1_000)

    assert error.value.status_code == 502
    assert str(error.value) == "Wise comparison is temporarily unavailable."


@pytest.mark.asyncio
async def test_invalid_json_shape_becomes_clean_service_error() -> None:
    async def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"unexpected": True})

    transport = httpx.MockTransport(handler)
    async with httpx.AsyncClient(transport=transport) as http_client:
        client = WiseComparisonClient(
            http_client,
            base_url="https://wise.test",
        )
        with pytest.raises(WiseComparisonError) as error:
            await client.compare("USD", "INR", 1_000)

    assert str(error.value) == (
        "Wise returned an unexpected comparison response."
    )


@pytest.mark.asyncio
async def test_route_returns_clean_http_exception() -> None:
    class FailingClient:
        async def compare(
            self,
            source_currency: str,
            target_currency: str,
            send_amount: float,
        ) -> None:
            raise WiseComparisonError(
                "Wise comparison is temporarily unavailable.",
                status_code=502,
            )

    app.dependency_overrides[get_wise_client] = FailingClient
    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://landing.test",
        ) as client:
            response = await client.get(
                "/api/v1/remittance/comparison",
                params={
                    "source_currency": "USD",
                    "target_currency": "INR",
                    "send_amount": 1_000,
                },
            )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 502
    assert response.json() == {
        "detail": "Wise comparison is temporarily unavailable."
    }
