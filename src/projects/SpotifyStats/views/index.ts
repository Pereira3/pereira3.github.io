// The eighteen views, by id, in the order the engine lists them. Each is one file here
// exporting one component; views/props.ts says what they're all given.
import type { ComponentType } from "react";
import type { ViewId } from "@/projects/SpotifyStats/types";
import { ArtistsView } from "@/projects/SpotifyStats/views/Artists";
import { CardView } from "@/projects/SpotifyStats/views/Card";
import { CountriesView } from "@/projects/SpotifyStats/views/Countries";
import { DataView } from "@/projects/SpotifyStats/views/Data";
import { DevicesView } from "@/projects/SpotifyStats/views/Devices";
import { DiscoveryView } from "@/projects/SpotifyStats/views/Discovery";
import { HabitsView } from "@/projects/SpotifyStats/views/Habits";
import { LibraryView } from "@/projects/SpotifyStats/views/Library";
import { MixesView } from "@/projects/SpotifyStats/views/Mixes";
import { OfflinePrivateView } from "@/projects/SpotifyStats/views/OfflinePrivate";
import { OverviewView } from "@/projects/SpotifyStats/views/Overview";
import { PodcastsView } from "@/projects/SpotifyStats/views/Podcasts";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import { RecordsView } from "@/projects/SpotifyStats/views/Records";
import { ShuffleView } from "@/projects/SpotifyStats/views/Shuffle";
import { SkipsView } from "@/projects/SpotifyStats/views/Skips";
import { TimeView } from "@/projects/SpotifyStats/views/Time";
import { TimelineView } from "@/projects/SpotifyStats/views/Timeline";
import { TracksView } from "@/projects/SpotifyStats/views/Tracks";

export type { ViewProps, ViewQuery } from "@/projects/SpotifyStats/views/props";

export const views: { [Id in ViewId]: ComponentType<ViewProps<Id>> } = {
	overview: OverviewView,
	card: CardView,
	time: TimeView,
	habits: HabitsView,
	artists: ArtistsView,
	tracks: TracksView,
	podcasts: PodcastsView,
	timeline: TimelineView,
	discovery: DiscoveryView,
	records: RecordsView,
	mixes: MixesView,
	skips: SkipsView,
	shuffle: ShuffleView,
	devices: DevicesView,
	countries: CountriesView,
	offlinePrivate: OfflinePrivateView,
	library: LibraryView,
	data: DataView,
};
