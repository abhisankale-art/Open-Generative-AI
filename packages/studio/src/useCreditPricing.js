"use client";

import { useCallback, useEffect, useState } from "react";

let pricingRequest;

function normalizeModelKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^\/?api\/v1\//, "")
    .replace(/^\/+|\/+$/g, "");
}

function loadModelCosts() {
  if (!pricingRequest) {
    pricingRequest = fetch("/api/pricing", { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error(`Pricing request failed: ${response.status}`);
        return response.json();
      })
      .then((data) => data.modelCosts || {})
      .catch((error) => {
        console.error("[Studio] Unable to load credit prices:", error);
        return {};
      });
  }
  return pricingRequest;
}

export default function useCreditPricing() {
  const [modelCosts, setModelCosts] = useState({});

  useEffect(() => {
    let active = true;
    loadModelCosts().then((costs) => {
      if (active) setModelCosts(costs);
    });
    return () => {
      active = false;
    };
  }, []);

  const getCost = useCallback((modelId, endpoint, batchCount = 1, duration) => {
    const cost = [endpoint, modelId]
      .map(normalizeModelKey)
      .map((key) => modelCosts[key])
      .find((value) => Number.isFinite(value));
    if (!Number.isFinite(cost)) return null;
    const count = Number(batchCount);
    const modelKey = normalizeModelKey(endpoint || modelId);
    const durationCost = /^kling-v3\.0(?:-|$)/.test(modelKey) && Number.isFinite(Number(duration))
      ? Math.ceil(cost * Number(duration) / 5)
      : cost;
    return durationCost * (Number.isFinite(count) && count > 0 ? Math.floor(count) : 1);
  }, [modelCosts]);

  return { getCost };
}
