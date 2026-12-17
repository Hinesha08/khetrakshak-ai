export const API_URL = (
  import.meta.env?.VITE_API_URL || "http://localhost:8000"
)
  .trim()
  .replace(/\/$/, "");

export const DISTRICTS = [
  { id: "pune", nameKey: "district_pune", stateKey: "state_mh", lat: 18.52, lon: 73.86 },
  { id: "nashik", nameKey: "district_nashik", stateKey: "state_mh", lat: 20.0, lon: 73.79 },
  { id: "nagpur", nameKey: "district_nagpur", stateKey: "state_mh", lat: 21.15, lon: 79.09 },
  { id: "shimla", nameKey: "district_shimla", stateKey: "state_hp", lat: 31.1, lon: 77.17 },
  { id: "ludhiana", nameKey: "district_ludhiana", stateKey: "state_pb", lat: 30.9, lon: 75.86 },
  { id: "lucknow", nameKey: "district_lucknow", stateKey: "state_up", lat: 26.85, lon: 80.95 },
];
