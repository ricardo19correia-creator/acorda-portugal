import type {PresenterMoment,PresenterTerritory} from '@/lib/presenter'
// Compatibility for older imports. The game has no presenter, voice or placeholder.
type Props={categorySlug?:string;territory?:PresenterTerritory;className?:string;roundKey:string;round:number;prompt:string;moment:PresenterMoment;questionId?:string;blocked?:boolean;compact?:boolean}
export function MatchPresenter(_props:Props){return null}
