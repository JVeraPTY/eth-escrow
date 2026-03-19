import {formatUnits} from "ethers";

export function shortenAddress(address: string | null | undefined) {
  if (!address) return "Not connected";
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function isZeroAddress(address: string) {
  return /^0x0{40}$/i.test(address);
}

export function formatTokenAmount(value: bigint, decimals: number, fractionDigits = 4) {
  const formatted = Number(formatUnits(value, decimals));
  if (!Number.isFinite(formatted)) return formatUnits(value, decimals);
  return formatted.toLocaleString(undefined, {
    maximumFractionDigits: fractionDigits
  });
}

export function formatTimestamp(timestamp: bigint) {
  if (!timestamp) return "Pending";
  return new Date(Number(timestamp) * 1000).toLocaleString();
}

export function formatDurationMinutes(minutes: string) {
  if (!minutes) return "No definido";
  const numericMinutes = Number(minutes);
  if (!Number.isFinite(numericMinutes) || numericMinutes <= 0) return "No definido";
  if (numericMinutes < 60) return `${numericMinutes} min`;
  const hours = numericMinutes / 60;
  if (Number.isInteger(hours)) return `${hours} h`;
  return `${hours.toFixed(1)} h`;
}

export function normalizeError(error: unknown) {
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const maybeError = error as {shortMessage?: string; message?: string; reason?: string};
    return maybeError.shortMessage || maybeError.reason || maybeError.message || "Unknown error";
  }
  return "Unknown error";
}
