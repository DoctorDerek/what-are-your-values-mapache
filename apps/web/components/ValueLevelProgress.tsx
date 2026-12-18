import type { CatalogProgress } from "@game/ui/src/CatalogValueContent"
import { Progress } from "@/components/ui/progress"

export default function ValueLevelProgress({
  level,
  fraction,
  description,
  earned,
  required,
  target,
}: CatalogProgress) {
  return (
    <div
      aria-label={description}
      className="text-mapache-vivid-primary-raspberry contents font-bold xl:order-last xl:flex xl:w-44 xl:max-w-full xl:shrink-0 xl:flex-wrap xl:items-center xl:gap-x-3 xl:gap-y-1 xl:border-4 xl:border-black xl:bg-white xl:p-2 xl:font-black xl:uppercase xl:[--xp-column:10cqi]"
    >
      <span className="min-w-0 text-sm wrap-anywhere xl:basis-full xl:text-xl">
        <span className="xl:block xl:w-fit xl:max-w-full xl:min-w-[min(100%,calc(var(--xp-column)*1.5))] xl:text-right">
          {level}
        </span>
      </span>
      <Progress
        aria-label={target}
        value={earned}
        max={required}
        className="h-2 min-w-0 grow basis-full border border-black bg-white xl:h-3 xl:basis-[min(--spacing(24),var(--xp-column))] xl:border-2"
        indicatorClassName="bg-mapache-vivid-primary-raspberry transition-transform"
      />
      <span className="max-w-full min-w-0 text-sm wrap-anywhere xl:text-base">
        {fraction}
      </span>
    </div>
  )
}
