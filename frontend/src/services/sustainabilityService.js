import { apiRequest } from "./api";

export const SUSTAINABILITY_METHODOLOGY =
  "completed_exchanges_and_delivered_order_items";

export const SUSTAINABILITY_FIELDS = Object.freeze([
  "completed_exchanges",
  "delivered_purchases",
  "delivered_sales",
  "purchased_items",
  "sold_items",
  "distinct_circulated_garments",
]);

function protocolError(message) {
  const error = new Error(message);
  error.name = "SustainabilityProtocolError";
  return error;
}

function validateCounter(value, field) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw protocolError(
      `Indicador de sostenibilidad inv\u00e1lido: ${field}.`
    );
  }

  return value;
}

export function validateSustainability(data) {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw protocolError(
      "La respuesta de sostenibilidad no es v\u00e1lida."
    );
  }

  const result = {};

  for (const field of SUSTAINABILITY_FIELDS) {
    if (!Object.hasOwn(data, field)) {
      throw protocolError(
        `Indicador no disponible: ${field}.`
      );
    }

    result[field] = validateCounter(
      data[field],
      field
    );
  }

  if (
    data.methodology !== SUSTAINABILITY_METHODOLOGY
  ) {
    throw protocolError(
      "Metodolog\u00eda de sostenibilidad no reconocida."
    );
  }

  if (
    result.purchased_items <
    result.delivered_purchases
  ) {
    throw protocolError(
      "Los indicadores de compras son inconsistentes."
    );
  }

  if (
    result.sold_items <
    result.delivered_sales
  ) {
    throw protocolError(
      "Los indicadores de ventas son inconsistentes."
    );
  }

  const maximum =
    result.completed_exchanges +
    result.purchased_items +
    result.sold_items;

  if (
    !Number.isSafeInteger(maximum) ||
    result.distinct_circulated_garments > maximum
  ) {
    throw protocolError(
      "El total de prendas reutilizadas es inconsistente."
    );
  }

  return Object.freeze({
    ...result,
    methodology: SUSTAINABILITY_METHODOLOGY,
  });
}

export async function getMySustainability(
  token,
  signal
) {
  if (
    typeof token !== "string" ||
    token.trim().length === 0
  ) {
    throw new Error(
      "Se requiere una sesi\u00f3n autenticada."
    );
  }

  const response = await apiRequest(
    "/sustainability/me",
    {
      method: "GET",
      token,
      signal,
      cache: "no-store",
    }
  );

  return validateSustainability(response);
}

const sustainabilityService = Object.freeze({
  getMySustainability,
});

export default sustainabilityService;
