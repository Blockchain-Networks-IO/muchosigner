/**
 * mucho — contratos compartidos (cliente/servidor) de la integración con
 * Mucho Finance: Refuel (gas) y DCA en Arbitrum One.
 *
 * Este módulo es PURO (sin React, sin viem, sin Node) para poder compartirse
 * entre el router tRPC del servidor (`server/muchoRouter.ts`) y el cliente
 * (`client/src/lib/web3/mucho/*`), evitando que los esquemas de la API se
 * desincronicen entre ambas patas.
 *
 * Origen de la especificación: `docs/DCA_Integration_Kit.zip` y
 * `docs/Refuel_Integration_Kit.zip` (guías de integración de Mucho Finance).
 */
import { z } from "zod";

/** Base por defecto de la API MuchoIndex. Sobreescribible en el servidor con
 * `MUCHO_API_BASE` (ver `server/_core/env.ts`). */
export const MUCHO_API_DEFAULT_BASE = "https://apiindex.mucho.finance";

/** Arbitrum One. Toda la integración (contratos + tokens) vive aquí. */
export const ARBITRUM_CHAIN_ID = 42161;

// ─── Refuel: POST /refuel/permit ─────────────────────────────────────────────

const hex32 = z
  .string()
  .regex(/^0x[0-9a-fA-F]{64}$/, "Debe ser un valor hex de 32 bytes (0x + 64).");
const address = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/, "Dirección EVM inválida.");

/**
 * Cuerpo que la API de Mucho espera para ejecutar el Refuel: la firma EIP-2612
 * (permit) del usuario sobre el token de pago. La plataforma de Mucho ejecuta
 * la tx on-chain pagando el gas, así que el usuario no necesita ETH para esto.
 */
export const refuelPermitInput = z.object({
  refueler: address,
  deadline: z.number().int().positive(),
  v: z.number().int().min(27).max(28),
  r: hex32,
  s: hex32,
});
export type RefuelPermitInput = z.infer<typeof refuelPermitInput>;

// ─── DCA: GET /dca/quote ─────────────────────────────────────────────────────

/**
 * Validación de ruta/cotización antes de crear un DCA. Devuelve `{ status,
 * route }`. El frontend la usa como pre-chequeo (la ruta de swap es válida)
 * antes de firmar el `createExchanger`.
 */
export const dcaQuoteInput = z.object({
  token: address,
  amount: z.string().regex(/^\d+$/, "amount en unidades mínimas (entero)."),
  decimals: z.number().int().min(0).max(36),
  sourceAddress: address,
  tokenDestination: z.string().min(1).max(64),
  addressDestination: z.string().min(1).max(128),
  networkDestination: z.string().min(1).max(32),
});
export type DcaQuoteInput = z.infer<typeof dcaQuoteInput>;

// ─── DCA settings: DELETE /dca/settings/pauses ───────────────────────────────

/**
 * Mensaje EIP-191 que el usuario firma para autenticarse ante los endpoints de
 * settings DCA (alertas/pausas off-chain). Texto EXACTO esperado por la API de
 * Mucho (ver guía §4).
 */
export const DCA_SETTINGS_MESSAGE = "I authorize saving my DCA settings";

/**
 * Borra las pausas off-chain que el ExchangeService haya registrado (p. ej. tras
 * fallos repetidos). Se llama tras reanudar on-chain (enableContract), ver §3.5.
 * Auth = firma EIP-191 (`sig`, 65 bytes) del `ownerAddress`.
 *
 * El campo es `exchangerAddress`, que es el que lee MuchoIndex
 * (`dcaSettingsRouter.delete("/pauses")`). Hasta el 15-10-2026 se mandaba
 * como `exchanger`: la API contestaba 400 y, como el reanudar no esperaba a
 * esto, la pausa del servidor nunca se borraba sin que nadie lo viera.
 */
const sig65 = z
  .string()
  .regex(/^0x[0-9a-fA-F]{130}$/, "Firma EIP-191 inválida (65 bytes).");

export const deletePausesInput = z.object({
  ownerAddress: address,
  sig: sig65,
  exchangerAddress: address,
});
export type DeletePausesInput = z.infer<typeof deletePausesInput>;

// ─── DCA settings: alertas por email, pausas y «esperando precio» ───────────

/** Lista de estrategias del usuario para las consultas por lote. */
const exchangerList = z.array(address).min(1).max(100);

export const dcaSettingsGetInput = z.object({ ownerAddress: address });

/** Alta/cambio de las alertas por email (`POST /dca/settings`). */
export const dcaSettingsSaveInput = z.object({
  ownerAddress: address,
  sig: sig65,
  email: z.string().trim().email("Email inválido.").max(254),
  alertOnSuccess: z.boolean(),
  alertOnFailure: z.boolean(),
});
export type DcaSettingsSaveInput = z.infer<typeof dcaSettingsSaveInput>;

export const dcaSettingsDeleteInput = z.object({ ownerAddress: address, sig: sig65 });

export const dcaPausesInput = z.object({
  ownerAddress: address,
  exchangers: exchangerList,
});

export const dcaWaitingPriceInput = z.object({ exchangers: exchangerList });

export interface DcaSettings {
  ownerAddress: string;
  email: string;
  alertOnSuccess: boolean;
  alertOnFailure: boolean;
}

/** Pausa que el ExchangeService registra tras fallos seguidos (Mongo
 * `exchanger_pauses`): la estrategia no compra aunque on-chain esté activa. */
export interface DcaPause {
  exchangerAddress: string;
  reason: string;
  pausedAt: string;
  consecutiveFailures: number;
  lastFailureMessage: string;
}

/** Estrategia con precio máximo cuyo precio actual lo supera: espera sin
 * mover fondos (Mongo `exchanger_waiting_price`). */
export interface DcaWaitingPrice {
  exchangerAddress: string;
  currentPrice: number;
  maxPrice: number;
  tokenDestination: string;
  message: string;
  updatedAt?: string;
}

// ─── Nivel Premium (comisión de cada compra) ────────────────────────────────

export const premiumLevelInput = z.object({ address });

/**
 * Mensaje que firma una cuenta del monedero para recibir el nivel de socio de
 * su dueño en MuchoPremium (`POST /premium/grant` de MuchoIndex lo verifica
 * con EXACTAMENTE este texto: si cambia aquí, cambia allí). Lleva la dirección
 * para que la firma no valga para otra.
 */
export function premiumGrantMessage(address: string): string {
  return `Mucho: aplica mi nivel de socio a ${address.toLowerCase()}`;
}

export const applyPremiumInput = z.object({ address, sig: sig65 });

/**
 * Direcciones que una CUENTA puede tener con su nivel de socio desde el
 * monedero (decisión del dueño, 15-10-2026). Lo impone MuchoIndex contando en
 * el contrato, también las registradas en mucho.finance; aquí solo se enseña.
 */
export const PREMIUM_ADDRESS_LIMIT = 10;

/** Estado de las direcciones con nivel: las cuentas del monedero que se miran. */
export const premiumAddressesInput = z.object({ addresses: z.array(address).max(60) });

/** Añadir una dirección (del monedero, de un aparato o externa), firmada por ella. */
export const addPremiumAddressInput = z.object({
  address,
  sig: sig65,
  /** Externa: se apunta en la lista del usuario (las suyas ya las conoce el cliente). */
  external: z.boolean().optional(),
  label: z.string().trim().max(40).optional(),
});

export const removePremiumAddressInput = z.object({ address });

/** De dónde le viene el nivel a la cuenta (MuchoIndex `levelForAccount`). */
export type PremiumSource = "own" | "cesion" | "admin" | null;

/**
 * Qué se le dice al socio debajo de sus estrategias DCA (decisión del dueño,
 * 16-10-2026): ni el porcentaje que paga ni cuánto se ahorraría —ningún
 * porcentaje—, solo si tiene las mejores condiciones o cómo mejorarlas.
 * `addressLevel` es el nivel que el CONTRATO ve en la dirección que paga;
 * `accountLevel`, el de su cuenta (undefined si no se sabe). Si la cuenta
 * tiene más nivel que la dirección, lo que falta es APLICARLO, no comprarlo.
 */
export function dcaFeeMessage(
  addressLevel: number,
  accountLevel?: number,
): { kind: "best" | "apply" | "upgrade"; text: string } {
  if (accountLevel !== undefined && accountLevel > addressLevel) {
    return {
      kind: "apply",
      text: "Tu nivel de socio aún no se aplica a esta cuenta: aplícalo en «Direcciones con tu nivel de socio».",
    };
  }
  if (addressLevel >= 3) return { kind: "best", text: "Se te aplican las condiciones del equipo de Mucho." };
  if (addressLevel === 2) return { kind: "best", text: "Se te aplican las condiciones de Ser Superior, las mejores para los socios." };
  if (addressLevel === 1) {
    return {
      kind: "upgrade",
      text: "Puedes mejorar las condiciones que se aplican a tus estrategias DCA haciéndote Ser Superior.",
    };
  }
  return {
    kind: "upgrade",
    text: "Puedes mejorar las condiciones que se aplican a tus estrategias DCA haciéndote socio del Club o Ser Superior.",
  };
}

// ─── Estados de MExchangeTransaction ─────────────────────────────────────────

/**
 * `MExchangerTransactionState`. El estado 8 (WAITING_PRICE) solo lo generan
 * exchangers v2+. Etiquetas en español para la UI.
 */
export const TX_STATE_LABELS: Record<number, string> = {
  0: "Sin iniciar",
  1: "Liquidez obtenida",
  2: "En DM2",
  3: "DM2 obtenido",
  4: "Intercambio pendiente",
  5: "Completada",
  6: "Falló (reintentando)",
  7: "Falló (fondos devueltos)",
  8: "Esperando precio",
};

/** Estados que representan una ejecución terminada con éxito. */
export const TX_STATE_COMPLETED = 5;
