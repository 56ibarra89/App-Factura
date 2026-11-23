import {
  ApiClientError,
  getApiBaseUrl,
  runtimeConfigGateway,
  type RuntimeConfigGateway,
} from "../../../shared/api";
import { localStore } from "../../../shared/storage/storage";
import type { DeliveryRulesConfig } from "../model/delivery.types";

export const DELIVERY_RULES_KEY = "delivery_rules";

export const DEFAULT_DELIVERY_RULES: DeliveryRulesConfig = {
  freeDeliveryEnabled: false,
  freeDeliveryMinAmount: 0,
  zones: [],
};

export interface DeliveryRulesGateway {
  load(): Promise<DeliveryRulesConfig>;
  save(config: DeliveryRulesConfig): Promise<void>;
}

function readDeliveryRules(value: unknown): DeliveryRulesConfig | null {
  const config = value as Partial<DeliveryRulesConfig> | null;
  if (!config || !Array.isArray(config.zones)) return null;
  return {
    ...(config.useZonePricing === true || config.zones.length > 0 ? { useZonePricing: true as const } : {}),
    freeDeliveryEnabled: config.freeDeliveryEnabled === true,
    freeDeliveryMinAmount:
      typeof config.freeDeliveryMinAmount === "number" ? config.freeDeliveryMinAmount : 0,
    zones: config.zones,
  };
}

function cacheDeliveryRules(key: string, config: DeliveryRulesConfig): void {
  try {
    localStore.setItem(key, JSON.stringify(config));
  } catch {
    // La caché local es opcional.
  }
}

export function createDeliveryRulesGateway(
  runtime: RuntimeConfigGateway = runtimeConfigGateway,
): DeliveryRulesGateway {
  return {
    async load(): Promise<DeliveryRulesConfig> {
      const cacheKey = `${DELIVERY_RULES_KEY}:${getApiBaseUrl()}`;
      try {
        const payload = await runtime.get<unknown>(DELIVERY_RULES_KEY);
        const config = readDeliveryRules(payload) ?? DEFAULT_DELIVERY_RULES;
        cacheDeliveryRules(cacheKey, config);
        return config;
      } catch (error) {
        if (error instanceof ApiClientError && (error.status === 401 || error.status === 403)) {
          throw error;
        }
        console.warn("No se pudo cargar la configuración de delivery:", error);
        try {
          const cached = localStore.getItem(cacheKey);
          return readDeliveryRules(cached && JSON.parse(cached)) ?? DEFAULT_DELIVERY_RULES;
        } catch {
          return DEFAULT_DELIVERY_RULES;
        }
      }
    },

    async save(config: DeliveryRulesConfig): Promise<void> {
      const cacheKey = `${DELIVERY_RULES_KEY}:${getApiBaseUrl()}`;
      const savedConfig: DeliveryRulesConfig = config.zones.length > 0
        ? { ...config, useZonePricing: true }
        : config;
      await runtime.save(DELIVERY_RULES_KEY, savedConfig);
      cacheDeliveryRules(cacheKey, savedConfig);
    },
  };
}

export const deliveryRulesGateway = createDeliveryRulesGateway();
