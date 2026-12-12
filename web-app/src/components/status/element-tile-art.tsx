/**
 * Periodic-table tile for error pages, adapted from "Notfoundium" in
 * 404 animations by Colorion (https://404.colorion.co,
 * https://github.com/ckissi/404-animations), MIT licensed.
 * Changes: Laboratory theme tokens (light and dark), a symbol per error code,
 * and it is decorative here because the page heading states the error.
 */
const ELEMENTS: Record<string, { sym: string; name: string; mass: string }> = {
  "404": { sym: "Nf", name: "NOTFOUNDIUM", mass: "(?)" },
  "500": { sym: "Er", name: "ERRORIUM", mass: "(!)" },
};

export function ElementTileArt({ code = "404", className = "" }: { code?: string; className?: string }) {
  const el = ELEMENTS[code] ?? { sym: "Uk", name: "UNKNOWNIUM", mass: "(?)" };
  return (
    <div aria-hidden="true" className={`el-404 ${className}`}>
      <div className="el-orbit el-orbit-a">
        <i />
      </div>
      <div className="el-orbit el-orbit-b">
        <i />
      </div>
      <div className="el-tile">
        <span className="el-num">{code}</span>
        <span className="el-mass">{el.mass}</span>
        <span className="el-sym">{el.sym}</span>
        <span className="el-name">{el.name}</span>
      </div>
    </div>
  );
}
