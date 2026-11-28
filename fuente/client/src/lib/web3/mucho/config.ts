/**
 * Configuración on-chain de la integración con Mucho Finance (Arbitrum One).
 *
 * Direcciones tomadas de `docs/DCA_Integration_Kit.zip` y
 * `docs/Refuel_Integration_Kit.zip`.
 */
import { arbitrum } from "viem/chains";
import type { Address } from "viem";
import { ARBITRUM_CHAIN_ID } from "@shared/mucho";

export { ARBITRUM_CHAIN_ID };
export const arbitrumChain = arbitrum;

/**
 * RPC de Arbitrum para lecturas y para que Turnkey haga el broadcast de las
 * txs firmadas (signAndSendTransaction necesita un `rpcUrl`). Por defecto, el
 * RPC público de la cadena; sobreescribible con `VITE_ARBITRUM_RPC_URL` (mejor
 * fiabilidad / límites más altos).
 */
export const ARBITRUM_RPC_URL =
  (import.meta.env.VITE_ARBITRUM_RPC_URL as string | undefined)?.trim() ||
  arbitrum.rpcUrls.default.http[0];

/** Contratos y tokens (Arbitrum One). */
export const MUCHO = {
  /** Contrato principal de Refuel. */
  refuel: "0x3eCcD2A96d66BDA3142614d9AcD8C2566F5dbce0",
  /**
   * Factory v6 — crea las estrategias DCA nuevas (contratos VERSION 4: la
   * cuenta ejecutora se puede rotar desde el operador central sin pedir nada
   * al usuario, y mantiene la comisión en DEPÓSITO de la v5). Es la MISMA que
   * usa mucho.finance (`mucho-finance/client/src/Views/DCA/Config/contracts.ts`,
   * 26-11-2026); el monedero siguió con la v5 hasta el 28-11-2026. Mismo
   * `createExchanger`, mismo Reader y mismo gestor de comisiones (comprobado en
   * cadena). Las estrategias ya creadas siguen en su contrato.
   */
  exchangerFactory: "0x702F44c8ad2ccC1A5d0475626977E281A27E5b56",
  /** Factory v5 (VERSION 3): solo como referencia de las estrategias anteriores. */
  exchangerFactoryV5: "0x2Bf04e6a86CB6D132AC81FAc23A2D44596F2d9D1",
  /** Factory v4 (VERSION 2): solo como referencia de las estrategias antiguas. */
  exchangerFactoryV4: "0x1D4EC0a6B61360160CC3Da8Ff0B02230b59E86BC",
  /** Reader v57 — lee todas las estrategias de un usuario de una vez. */
  exchangerReader: "0xac65EcF7bE44aE5fE1695c0646f01dA27848A002",
  /** USDC nativo en Arbitrum (6 decimales) — token de entrada/pago. */
  usdc: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
  /** Gestor de comisiones por nivel Premium (proxy). Al que se «actualizan»
   * las estrategias que aún apuntan al gestor antiguo. */
  feeManagerProxy: "0xe41fcF248d1c249Bb908BeDD0DCDd1910c733bE4",
  /** Gestor de comisiones antiguo (`MExchangerFeeManagerSimple`). */
  oldFeeManager: "0x530F46971C3626088FCAa948e82b30527709cCf0",
} as const satisfies Record<string, Address>;

/** Por debajo de esta versión, una estrategia se ofrece «pasar a la versión
 * nueva». Es el MISMO umbral que mucho.finance (`DCACard`: `version < 3`): la
 * v4 de la Factory v6 solo cambia la cuenta ejecutora, que la v3 ya tiene
 * bien, así que no se le pide a nadie que rehaga una estrategia v3. */
export const DCA_CURRENT_VERSION = 3;

/** Versión de contrato que crea la Factory actual (v6). */
export const DCA_CREATED_VERSION = 4;

/**
 * Cuenta ejecutora del DCA (26-11-2026). Las estrategias cuyo `executor()` sea
 * otra cuenta pertenecen a la infraestructura anterior: están pausadas, su
 * EXECUTOR_ROLE es inmutable y el servicio no puede operarlas aunque se
 * reactiven. No se reanudan desde aquí: se migran en mucho.finance
 * (`DCA_MIGRATION_URL`), que crea una nueva con la misma configuración.
 */
export const DCA_EXECUTOR_ADDRESS: Address = "0xD599aeCde21034Df9BbF2a9a1aaDdc2DAa6C0976";
export const DCA_MIGRATION_URL = "https://app.mucho.finance/dca";

export const USDC_DECIMALS = 6;

/** Tipo de tx para la API de Turnkey al firmar+broadcastear EVM. */
export const TURNKEY_TX_TYPE_ETHEREUM = "TRANSACTION_TYPE_ETHEREUM" as const;

/** Frecuencias habituales (segundos): rótulo de las ya creadas y atajos del
 * formulario. La frecuencia es libre (valor + unidad, ver `dcaTargets.ts`),
 * con un mínimo de 10 min, como Mucho Finance. */
export const DCA_FREQUENCIES = [
  { label: "Cada 10 min", seconds: 600 },
  { label: "Cada 30 min", seconds: 1_800 },
  { label: "Cada hora", seconds: 3_600 },
  { label: "Cada 6 horas", seconds: 21_600 },
  { label: "Diaria", seconds: 86_400 },
  { label: "Semanal", seconds: 604_800 },
] as const;
