import {
  AlertTriangle,
  CheckCircle2,
  Info,
  OctagonAlert,
  ShieldAlert,
} from "lucide-react";
import type { AqiCategoryMeta } from "@shared/schemas";
import { AQI_CATEGORY_STYLES } from "../../utils/aqiTheme";

interface CategoryBadgeProps {
  category: AqiCategoryMeta;
  size?: "sm" | "md";
}

function CategoryIcon({
  iconName,
  className,
}: {
  iconName: "check" | "info" | "alert" | "shield" | "octagon";
  className: string;
}) {
  switch (iconName) {
    case "check":
      return <CheckCircle2 className={className} aria-hidden="true" />;
    case "info":
      return <Info className={className} aria-hidden="true" />;
    case "alert":
      return <AlertTriangle className={className} aria-hidden="true" />;
    case "shield":
      return <ShieldAlert className={className} aria-hidden="true" />;
    case "octagon":
      return <OctagonAlert className={className} aria-hidden="true" />;
  }
}

export function CategoryBadge({ category, size = "md" }: CategoryBadgeProps) {
  const style = AQI_CATEGORY_STYLES[category.id];
  const padding = size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${padding} ${style.badgeClass}`}
    >
      <CategoryIcon iconName={style.iconName} className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} />
      <span>{category.label}</span>
      <span className="font-normal opacity-80">(US AQI {category.rangeLabel})</span>
    </span>
  );
}
