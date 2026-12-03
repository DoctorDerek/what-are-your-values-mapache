import { FIRST_ARRIVAL_PRESENTATION } from "@game/data/src/FirstArrivalPresentation"
import MapacheScreen from "@/components/MapacheScreen"

export default function GameFrame() {
  return (
    <MapacheScreen viewport="fixed" aria-busy="true" className="text-white">
      <span className="text-xl font-black">
        {FIRST_ARRIVAL_PRESENTATION.creatorWebsiteLabel}
      </span>
    </MapacheScreen>
  )
}
