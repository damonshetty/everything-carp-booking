import VenueMap from '@/src/components/VenueMap'; import { useCached } from '@/src/lib/useCached'; import { fetchPins } from '@/src/lib/directory';
export default function MapTab() { const { data } = useCached('pins', fetchPins); return <VenueMap pins={data || []} />; }
