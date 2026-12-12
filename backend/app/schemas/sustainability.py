"""Personal circular economy indicators."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class SustainabilityResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    completed_exchanges: int = Field(ge=0)
    delivered_purchases: int = Field(ge=0)
    delivered_sales: int = Field(ge=0)

    purchased_items: int = Field(ge=0)
    sold_items: int = Field(ge=0)

    distinct_circulated_garments: int = Field(ge=0)

    methodology: Literal[
        "completed_exchanges_and_delivered_order_items"
    ] = "completed_exchanges_and_delivered_order_items"

    @model_validator(mode="after")
    def validate_totals(self):
        if self.purchased_items < self.delivered_purchases:
            raise ValueError("Compras inconsistentes.")

        if self.sold_items < self.delivered_sales:
            raise ValueError("Ventas inconsistentes.")

        maximum = (
            self.completed_exchanges
            + self.purchased_items
            + self.sold_items
        )

        if self.distinct_circulated_garments > maximum:
            raise ValueError("Total de prendas inconsistente.")

        return self
