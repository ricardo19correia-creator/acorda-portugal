import JourneyBoard from '@/components/journey/JourneyBoard'
import { JOURNEY_MAX } from '@/lib/journey'
export const metadata={title:'Jornada Nacional | Acorda Portugal',description:`O teu caminho até ao nível ${JOURNEY_MAX.toLocaleString('pt-PT')} e às 18 maestrias de Portugal.`}
export default function Page(){return <JourneyBoard/>}
