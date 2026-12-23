// 排軸清單: 這份軸是物攻 / 特攻 / 混合 (12/19 使用者:「在展開前幫我加個物攻/特攻/混和 的 icon」)
//   圖 = 遊戲的「物理 / 特殊招式威力增強」(紅爆炸 / 藍漩渦, status-icons.ts 的 ICON_OF 物理 / 特殊 同一組; 12/23 使用者:「改成物增特增的 icon」); 混合 = 兩張疊在一起
//   判斷只有一支: damage-split.ts 的 damageClass (少的那一邊 < 1/3 = 算多的那一邊)
import { DAMAGE_CLASS_LABELS, type DamageClass } from "@/lib/axis/damage-split";
import { battleIconSrc } from "@/lib/axis/status-icons";
import { cn } from "@/lib/utils";

const FILES: Record<DamageClass, readonly string[]> = { physical: ["boost_physical"], special: ["boost_special"], mixed: ["boost_physical", "boost_special"] };

export function DamageClassIcon({ cls, className }: { cls: DamageClass; className?: string }) {
  const label = DAMAGE_CLASS_LABELS[cls];
  return (
    <span role="img" aria-label={label} title={label} className={cn("inline-flex shrink-0 items-center", className)}>
      {FILES[cls].map((f, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={f} src={battleIconSrc(f)} alt="" draggable={false} className={cn("size-[1.125rem] shrink-0", i > 0 && "-ml-2")} />
      ))}
    </span>
  );
}
