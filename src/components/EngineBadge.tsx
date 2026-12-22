import { adapterOf } from "../engines";
import type { EngineId } from "../types";

export function EngineBadge({ engine, size = 16 }: { engine: EngineId; size?: number }) {
  const a = adapterOf(engine);
  return (
    <span
      className="ebadge"
      title={a.label}
      style={{ width: size, height: size, fontSize: size * 0.58 }}
    >
      {a.badge}
    </span>
  );
}
