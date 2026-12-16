<script lang="ts">
	import { MapPinPlus, RefreshCw, SlidersHorizontal } from 'lucide-svelte';
	import { untrack } from 'svelte';
	import { rehydrateClimateSeries } from '$lib/climate-shared';
	import ActivityDrawer from '$lib/components/ActivityDrawer.svelte';
	import ConfirmDeleteModal from '$lib/components/ConfirmDeleteModal.svelte';
	import JapanMap, { type AppMode, type MapFocusTarget } from '$lib/components/JapanMap.svelte';
	import PlanningPanel from '$lib/components/PlanningPanel.svelte';
	import SearchPlaceBar from '$lib/components/SearchPlaceBar.svelte';
	import SettingsModal from '$lib/components/SettingsModal.svelte';
	import TimelineBar from '$lib/components/TimelineBar.svelte';
	import TripStepModal from '$lib/components/TripStepModal.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import FaIcon from '$lib/components/ui/FaIcon.svelte';
	import { CATEGORY_ICONS, UI_ICONS } from '$lib/icons';
	import { getTripDays } from '$lib/japan-bounds';
	import {
		CATEGORIES,
		type Activity,
		type Author,
		type Category,
		type ClimateDaySnapshot,
		type CompactClimateResponse,
		type SearchPlaceResult,
		type TripData,
		type TripMutation,
		type TripSettings,
		type TripStep,
		type WeatherLayerType
	} from '$lib/schemas';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let tripData = $state<TripData>(untrack(() => data.tripData));
	let tripLoaded = $state<boolean>(untrack(() => data.tripLoaded));
	let matchedEnvKey = $state<string | null>(untrack(() => data.matchedEnvKey));
	let syncError = $state<string | null>(untrack(() => data.syncError));
	let syncing = $state(false);
	let activeAuthor = $state<Author | null>(untrack(() => data.activeAuthor));

	let mode = $state<AppMode>('activities');
	let selectedCategories = $state<Category[]>([]);
	let mobileFiltersOpen = $state(false);
	let pickOnMap = $state(false);
	let repositioningActivity = $state(false);

	let activeActivity = $state<{ activity: Activity; isNew: boolean } | null>(null);
	let activeStepModal = $state<{ step: TripStep; isNew: boolean } | null>(null);
	let settingsOpen = $state(false);
	let focusTarget = $state<MapFocusTarget | null>(null);
	let pendingDelete = $state<{
		kind: 'activity' | 'step';
		id: string;
		label: string;
	} | null>(null);

	const tripDays = $derived(
		getTripDays(tripData.settings.startDate, tripData.settings.endDate)
	);
	let timelineIdx = $state(0);
	const safeTimelineIdx = $derived(Math.min(timelineIdx, Math.max(0, tripDays.length - 1)));
	const activeDate = $derived(tripDays[safeTimelineIdx] ?? tripData.settings.startDate);

	let activeLayer = $state<WeatherLayerType | null>('temperature');
	let climateSeries = $state<ClimateDaySnapshot[]>([]);
	let climateLoading = $state(false);
	let climateNonce = $state(0);
	let lastFetchAt = 0;

	async function fetchTripData(force = false) {
		const now = Date.now();
		if (!force && now - lastFetchAt < 20_000) return;
		lastFetchAt = now;
		syncing = true;

		try {
			// Send current version so server returns tiny { unchanged: true } when nothing changed
			const versionQuery = !force && tripLoaded ? `?v=${tripData.version}` : '';
			const res = await fetch(`/api/trip${versionQuery}`, { cache: 'no-store' });
			const json = (await res.json()) as {
				unchanged?: boolean;
				version?: number;
				data?: TripData;
				matchedEnvKey?: string;
				error?: string;
			};

			if (!res.ok) {
				syncError = json.error ?? 'Redis non connecté';
				return;
			}

			if (json.matchedEnvKey) matchedEnvKey = json.matchedEnvKey;
			syncError = null;

			if (json.unchanged) {
				return;
			}

			if (json.data) {
				tripData = json.data;
				tripLoaded = true;
			}
		} catch {
			syncError = 'Erreur réseau';
		} finally {
			syncing = false;
		}
	}

	// Background sync polling (every 45s when visible + on window focus) — zero localStorage
	$effect(() => {
		if (!tripLoaded) {
			void fetchTripData(true);
		}
		const poll = setInterval(() => {
			if (document.visibilityState === 'visible') {
				void fetchTripData(false);
			}
		}, 45_000);
		const onFocus = () => void fetchTripData(false);
		window.addEventListener('focus', onFocus);
		return () => {
			clearInterval(poll);
			window.removeEventListener('focus', onFocus);
		};
	});

	// Fetch compact climate series directly from SvelteKit API (no localStorage!)
	$effect(() => {
		if (!tripLoaded) return;
		const start = tripData.settings.startDate;
		const end = tripData.settings.endDate;
		const nonce = climateNonce;

		const controller = new AbortController();
		climateLoading = true;

		fetch(`/api/climate?start=${start}&end=${end}&r=${nonce}`, {
			cache: 'no-store',
			signal: controller.signal
		})
			.then((r) => r.json())
			.then((compact: CompactClimateResponse) => {
				if (!compact?.days) return;
				climateSeries = rehydrateClimateSeries(compact);
			})
			.catch(() => {})
			.finally(() => {
				if (!controller.signal.aborted) {
					climateLoading = false;
				}
			});

		return () => controller.abort();
	});

	async function mutateTrip(mutation: TripMutation) {
		syncing = true;
		try {
			const res = await fetch('/api/trip', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(mutation)
			});
			const json = (await res.json()) as {
				data?: TripData;
				matchedEnvKey?: string;
				error?: string;
			};
			if (!res.ok || !json.data) {
				syncError = json.error ?? 'Échec de sauvegarde Redis';
				return;
			}
			matchedEnvKey = json.matchedEnvKey ?? null;
			syncError = null;
			tripData = json.data;
			if (activeActivity && !activeActivity.isNew) {
				const synced = json.data.activities.find((a) => a.id === activeActivity?.activity.id);
				if (synced) {
					activeActivity = { activity: synced, isNew: false };
				}
			}
		} catch {
			syncError = 'Erreur réseau lors de la sauvegarde';
		} finally {
			syncing = false;
		}
	}

	async function handleSelectAuthor(author: Author) {
		activeAuthor = author;
		await fetch('/api/author', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ author })
		}).catch(() => {});
	}

	function handleSelectPlaceForActivity(place: SearchPlaceResult) {
		const author: Author = activeAuthor ?? 'Thomas';
		const now = new Date().toISOString();
		const draft: Activity = {
			id: crypto.randomUUID(),
			name: place.name,
			description: place.description || place.address,
			address: place.address,
			lat: place.lat,
			lng: place.lng,
			category: place.suggestedCategory,
			rating: 4,
			note: '',
			links: [],
			photos: [],
			createdBy: author,
			createdAt: now,
			updatedBy: author,
			updatedAt: now,
			history: [{ author, action: 'created', at: now, summary: 'Recherche carte' }]
		};
		pickOnMap = false;
		activeActivity = { activity: draft, isNew: true };
		focusTarget = {
			lat: place.lat,
			lng: place.lng,
			zoom: 13.5,
			nonce: Date.now()
		};
	}

	function handleMoveActivity(id: string, lat: number, lng: number) {
		const author: Author = activeAuthor ?? 'Thomas';
		const now = new Date().toISOString();
		const existing = tripData.activities.find((a) => a.id === id);

		if (existing) {
			const updated: Activity = {
				...existing,
				lat,
				lng,
				updatedBy: author,
				updatedAt: now,
				history: [
					...existing.history.slice(-14),
					{ author, action: 'updated', at: now, summary: 'Déplacé sur la carte' }
				]
			};
			tripData = {
				...tripData,
				activities: tripData.activities.map((a) => (a.id === id ? updated : a))
			};
			if (activeActivity && activeActivity.activity.id === id) {
				activeActivity = { activity: updated, isNew: false };
			}
			void mutateTrip({ action: 'upsert_activity', activity: updated });
			return;
		}

		if (activeActivity && activeActivity.activity.id === id) {
			activeActivity = {
				...activeActivity,
				activity: {
					...activeActivity.activity,
					lat,
					lng,
					updatedBy: author,
					updatedAt: now
				}
			};
		}
	}

	function handleMapClickCoordinates(lat: number, lng: number) {
		const author: Author = activeAuthor ?? 'Thomas';
		const now = new Date().toISOString();
		pickOnMap = false;

		if (mode === 'activities') {
			if (repositioningActivity && activeActivity) {
				repositioningActivity = false;
				handleMoveActivity(activeActivity.activity.id, lat, lng);
				return;
			}
			const draft: Activity = {
				id: crypto.randomUUID(),
				name: '',
				description: '',
				lat,
				lng,
				category: 'other',
				rating: 4,
				note: '',
				links: [],
				photos: [],
				createdBy: author,
				createdAt: now,
				updatedBy: author,
				updatedAt: now,
				history: [{ author, action: 'created', at: now, summary: 'Point manuel' }]
			};
			activeActivity = { activity: draft, isNew: true };
		} else {
			const draft: TripStep = {
				id: crypto.randomUUID(),
				title: '',
				type: 'milestone',
				date: activeDate,
				fromName: `${lat.toFixed(2)}, ${lng.toFixed(2)}`,
				fromLat: lat,
				fromLng: lng,
				note: '',
				booked: false,
				createdBy: author,
				createdAt: now,
				updatedBy: author,
				updatedAt: now
			};
			activeStepModal = { step: draft, isNew: true };
		}
	}

	function handleSaveActivity(updated: Activity, closeAfter = false) {
		const exists = tripData.activities.some((a) => a.id === updated.id);
		const activities = exists
			? tripData.activities.map((a) => (a.id === updated.id ? updated : a))
			: [updated, ...tripData.activities];
		tripData = { ...tripData, activities };
		if (closeAfter) {
			activeActivity = null;
		} else {
			activeActivity = { activity: updated, isNew: false };
		}
		void mutateTrip({ action: 'upsert_activity', activity: updated });
	}

	function handleDeleteActivity(id: string) {
		const target = tripData.activities.find((a) => a.id === id);
		pendingDelete = {
			kind: 'activity',
			id,
			label: target?.name || 'cette activité'
		};
	}

	function confirmDelete() {
		if (!pendingDelete) return;
		const target = pendingDelete;
		if (target.kind === 'activity') {
			tripData = {
				...tripData,
				activities: tripData.activities.filter((a) => a.id !== target.id)
			};
			activeActivity = null;
			void mutateTrip({ action: 'delete_activity', id: target.id });
		} else {
			tripData = {
				...tripData,
				tripSteps: tripData.tripSteps.filter((s) => s.id !== target.id)
			};
			activeStepModal = null;
			void mutateTrip({ action: 'delete_step', id: target.id });
		}
		pendingDelete = null;
	}

	function handleSaveStep(step: TripStep) {
		const exists = tripData.tripSteps.some((s) => s.id === step.id);
		const tripSteps = (
			exists
				? tripData.tripSteps.map((s) => (s.id === step.id ? step : s))
				: [...tripData.tripSteps, step]
		).sort((a, b) => a.date.localeCompare(b.date));
		tripData = { ...tripData, tripSteps };
		activeStepModal = null;
		focusTarget = {
			lat: step.fromLat,
			lng: step.fromLng,
			zoom: 7.5,
			nonce: Date.now()
		};
		void mutateTrip({ action: 'upsert_step', step });
	}

	function handleDeleteStep(id: string) {
		const target = tripData.tripSteps.find((s) => s.id === id);
		pendingDelete = {
			kind: 'step',
			id,
			label: target?.title || 'cette étape'
		};
	}

	function handleSaveSettings(settings: TripSettings) {
		tripData = { ...tripData, settings };
		void mutateTrip({ action: 'update_settings', settings });
	}

	function handleImportTripData(imported: TripData) {
		tripData = imported;
		void mutateTrip({ action: 'replace_all', data: imported });
	}

	async function handlePurgeClimateCache(): Promise<number> {
		const res = await fetch('/api/climate', {
			method: 'DELETE',
			cache: 'no-store'
		});
		const json = (await res.json()) as { cleared?: number };
		climateSeries = [];
		climateNonce += 1;
		return json.cleared ?? 0;
	}

	function toggleCategoryFilter(cat: Category) {
		selectedCategories = selectedCategories.includes(cat)
			? selectedCategories.filter((c) => c !== cat)
			: [...selectedCategories, cat];
	}

	const filteredActivities = $derived(
		selectedCategories.length === 0
			? tripData.activities
			: tripData.activities.filter((a) => selectedCategories.includes(a.category))
	);

	const currentClimateSnapshot = $derived(climateSeries[safeTimelineIdx] ?? null);
	const mustPickAuthor = $derived(!activeAuthor);
	const displayTitle = $derived(
		tripData.settings.tripTitle === 'Japon — Nell & Thomas'
			? 'Japon'
			: tripData.settings.tripTitle
	);
</script>

<main class="relative h-[100dvh] w-screen overflow-hidden bg-zinc-50">
	<!-- Fullscreen Map -->
	<JapanMap
		{mode}
		activities={filteredActivities}
		selectedActivityId={activeActivity?.activity.id ?? null}
		steps={tripData.tripSteps}
		{activeDate}
		{activeLayer}
		climateSnapshot={currentClimateSnapshot}
		pickMode={pickOnMap}
		pickBannerText={repositioningActivity
			? 'Cliquez sur la carte pour déplacer ce point'
			: undefined}
		{focusTarget}
		onMapClickCoordinates={handleMapClickCoordinates}
		onSelectActivity={(act) => {
			repositioningActivity = false;
			pickOnMap = false;
			activeActivity = { activity: act, isNew: false };
		}}
		onMoveActivity={handleMoveActivity}
		onSelectStep={(step) => {
			activeStepModal = { step, isNew: false };
			focusTarget = {
				lat: step.fromLat,
				lng: step.fromLng,
				zoom: 7.5,
				nonce: Date.now()
			};
		}}
	/>

	<!-- Top Navigation Bar (shadcn card + segmented tabs) -->
	<header
		class="pointer-events-none fixed top-2.5 right-2.5 left-2.5 z-30 flex items-center justify-between gap-1.5 sm:top-3 sm:right-4 sm:left-4"
	>
		<div
			class="pointer-events-auto flex min-w-0 items-center gap-1.5 rounded-xl border border-border bg-card/95 px-2 py-1 text-card-foreground shadow-sm ring-1 ring-black/5 backdrop-blur-md sm:gap-2 sm:px-3 sm:py-1.5"
		>
			<span class="hidden text-sm font-semibold tracking-tight text-foreground sm:inline">
				{displayTitle}
			</span>

			<div class="flex rounded-lg bg-muted p-0.5 text-xs font-medium sm:ml-1">
				<button
					type="button"
					onclick={() => {
						mode = 'activities';
						pickOnMap = false;
					}}
					class="flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 transition-all sm:px-3 {mode ===
					'activities'
						? 'bg-primary text-primary-foreground shadow-xs'
						: 'text-muted-foreground hover:text-foreground'}"
				>
					<FaIcon icon={UI_ICONS.map} class="text-[11px]" />
					<span>Activités</span>
				</button>
				<button
					type="button"
					onclick={() => {
						mode = 'planning';
						pickOnMap = false;
						activeActivity = null;
					}}
					class="flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 transition-all sm:px-3 {mode ===
					'planning'
						? 'bg-primary text-primary-foreground shadow-xs'
						: 'text-muted-foreground hover:text-foreground'}"
				>
					<FaIcon icon={UI_ICONS.compass} class="text-[11px]" />
					<span class="sm:hidden">Étapes</span>
					<span class="hidden sm:inline">Étapes & Météo</span>
				</button>
			</div>
		</div>

		<!-- Sync status + Refresh + Author badge + Settings -->
		<div class="pointer-events-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
			<button
				type="button"
				onclick={() => void fetchTripData(true)}
				class="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium shadow-sm ring-1 ring-black/5 backdrop-blur-md transition-colors {syncError
					? 'border-red-200 bg-red-50/95 text-primary'
					: 'border-border bg-card/95 text-foreground hover:bg-accent'}"
				title={syncError
					? syncError
					: matchedEnvKey
						? `Synchronisé via Redis (${matchedEnvKey})`
						: 'Synchroniser'}
			>
				<span
					class="h-2 w-2 rounded-full {syncError ? 'bg-primary' : 'bg-emerald-500'}"
				></span>
				<span class="hidden sm:inline">{syncError ? 'Redis hors ligne' : 'Sync'}</span>
				<RefreshCw class="h-3 w-3 {syncing ? 'animate-spin' : ''}" />
			</button>

			{#if activeAuthor}
				<button
					type="button"
					onclick={() => (settingsOpen = true)}
					class="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card/95 px-2.5 text-xs font-medium text-foreground shadow-sm ring-1 ring-black/5 backdrop-blur-md transition-colors hover:bg-accent"
				>
					<FaIcon icon={UI_ICONS.user} class="text-[11px] text-primary" />
					<span>{activeAuthor}</span>
				</button>
			{/if}

			<button
				type="button"
				onclick={() => (settingsOpen = true)}
				class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-border bg-card/95 text-muted-foreground shadow-sm ring-1 ring-black/5 backdrop-blur-md transition-colors hover:bg-accent hover:text-foreground"
				title="Paramètres"
			>
				<FaIcon icon={UI_ICONS.settings} class="text-xs" />
			</button>
		</div>
	</header>

	<!-- Activities Mode Overlay -->
	{#if mode === 'activities'}
		<div
			class="pointer-events-none fixed top-[54px] right-2.5 left-2.5 z-20 flex flex-col gap-1.5 sm:top-[60px] sm:right-4 sm:left-4 sm:gap-2"
		>
			<div class="pointer-events-auto flex w-full max-w-md items-center gap-1.5 sm:gap-2">
				<div class="min-w-0 flex-1">
					<SearchPlaceBar
						placeholder="Rechercher un lieu..."
						onSelectPlace={handleSelectPlaceForActivity}
					/>
				</div>
				<Button
					variant={pickOnMap ? 'default' : 'outline'}
					class="h-9 shrink-0 px-2.5 shadow-sm ring-1 ring-black/5 backdrop-blur-md sm:px-3"
					onclick={() => (pickOnMap = !pickOnMap)}
					title="Ajouter manuellement en cliquant sur la carte"
				>
					<MapPinPlus class="h-4 w-4" />
					<span class="hidden text-xs sm:inline">{pickOnMap ? 'Annuler' : 'Pointer'}</span>
				</Button>
				<Button
					variant={mobileFiltersOpen || selectedCategories.length > 0 ? 'default' : 'outline'}
					class="h-9 shrink-0 px-2.5 shadow-sm ring-1 ring-black/5 backdrop-blur-md sm:hidden"
					onclick={() => (mobileFiltersOpen = !mobileFiltersOpen)}
					title="Filtrer par catégorie"
				>
					<SlidersHorizontal class="h-3.5 w-3.5" />
					{#if selectedCategories.length > 0}
						<span class="text-xs">{selectedCategories.length}</span>
					{/if}
				</Button>
			</div>

			<!-- Wrapping Category Filter Bar -->
			<div
				class="pointer-events-auto w-full flex-wrap items-center gap-1.5 {mobileFiltersOpen
					? 'flex'
					: 'hidden sm:flex'}"
			>
				<button
					type="button"
					onclick={() => (selectedCategories = [])}
					class="flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium shadow-2xs transition-colors {selectedCategories.length ===
					0
						? 'border-zinc-900 bg-zinc-900 text-white'
						: 'border-border bg-card/95 text-foreground hover:bg-accent'}"
				>
					<SlidersHorizontal class="h-3 w-3" />
					<span class="tabular-nums">Tout ({tripData.activities.length})</span>
				</button>

				{#each CATEGORIES as cat (cat.id)}
					{@const active = selectedCategories.includes(cat.id)}
					{@const count = tripData.activities.filter((a) => a.category === cat.id).length}
					<button
						type="button"
						onclick={() => toggleCategoryFilter(cat.id)}
						class="flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium shadow-2xs transition-colors {active
							? 'border-transparent text-white shadow-xs'
							: 'border-border bg-card/95 text-foreground hover:bg-accent'}"
						style={active ? `background-color: ${cat.color};` : ''}
					>
						<FaIcon
							icon={CATEGORY_ICONS[cat.id]}
							class="text-[11px]"
							style={!active ? `color: ${cat.color};` : ''}
						/>
						<span>{cat.label}</span>
						{#if count > 0}
							<span class="opacity-70 tabular-nums">({count})</span>
						{/if}
					</button>
				{/each}
			</div>
		</div>
	{/if}

	<!-- Planning & Climate Mode Panel -->
	{#if mode === 'planning'}
		<PlanningPanel
			steps={tripData.tripSteps}
			{activeDate}
			{activeLayer}
			climateSnapshot={currentClimateSnapshot}
			{climateLoading}
			pickStepOnMap={pickOnMap}
			onTogglePickStepOnMap={() => (pickOnMap = !pickOnMap)}
			onSelectLayer={(layer) => (activeLayer = layer)}
			onRetryClimate={() => (climateNonce += 1)}
			onOpenNewStep={() => {
				const author: Author = activeAuthor ?? 'Thomas';
				const now = new Date().toISOString();
				activeStepModal = {
					isNew: true,
					step: {
						id: crypto.randomUUID(),
						title: '',
						type: 'train',
						date: activeDate,
						fromName: '',
						fromLat: 35.68,
						fromLng: 139.77,
						note: '',
						booked: false,
						createdBy: author,
						createdAt: now,
						updatedBy: author,
						updatedAt: now
					}
				};
			}}
			onSelectStep={(step) => {
				activeStepModal = { step, isNew: false };
				focusTarget = {
					lat: step.fromLat,
					lng: step.fromLng,
					zoom: 7.5,
					nonce: Date.now()
				};
			}}
		/>
	{/if}

	<!-- Activity Details / Editor Drawer -->
	{#if mode === 'activities' && activeActivity}
		<ActivityDrawer
			activity={activeActivity.activity}
			isNew={activeActivity.isNew}
			activeAuthor={activeAuthor ?? 'Thomas'}
			isRepositioning={repositioningActivity && pickOnMap}
			onToggleReposition={() => {
				const next = !(repositioningActivity && pickOnMap);
				repositioningActivity = next;
				pickOnMap = next;
			}}
			onFocusLocation={(lat, lng) => {
				focusTarget = { lat, lng, zoom: 13.5, nonce: Date.now() };
			}}
			onSave={handleSaveActivity}
			onDelete={handleDeleteActivity}
			onClose={() => {
				repositioningActivity = false;
				pickOnMap = false;
				activeActivity = null;
			}}
		/>
	{/if}

	<!-- Trip Step Modal -->
	{#if activeStepModal}
		<TripStepModal
			step={activeStepModal.step}
			isNew={activeStepModal.isNew}
			activeAuthor={activeAuthor ?? 'Thomas'}
			onSave={handleSaveStep}
			onDelete={handleDeleteStep}
			onClose={() => (activeStepModal = null)}
		/>
	{/if}

	<!-- Bottom Timeline Slider -->
	<div class="pointer-events-none fixed right-3 bottom-3 left-3 z-20">
		<TimelineBar
			days={tripDays}
			activeIndex={safeTimelineIdx}
			onChangeIndex={(idx) => (timelineIdx = idx)}
			steps={tripData.tripSteps}
		/>
	</div>

	<!-- Settings & Author Gate Modal -->
	<SettingsModal
		open={settingsOpen || mustPickAuthor}
		{mustPickAuthor}
		{activeAuthor}
		settings={tripData.settings}
		{tripData}
		{matchedEnvKey}
		{syncError}
		onSelectAuthor={handleSelectAuthor}
		onSaveSettings={handleSaveSettings}
		onImportTripData={handleImportTripData}
		onPurgeClimateCache={handlePurgeClimateCache}
		onClose={() => (settingsOpen = false)}
	/>

	<!-- Confirm Delete Modal -->
	<ConfirmDeleteModal
		open={Boolean(pendingDelete)}
		title={pendingDelete?.kind === 'activity'
			? 'Supprimer cette activité ?'
			: 'Supprimer cette étape ?'}
		description={pendingDelete
			? `« ${pendingDelete.label} » sera définitivement supprimé de votre voyage partagé.`
			: ''}
		onConfirm={confirmDelete}
		onCancel={() => (pendingDelete = null)}
	/>
</main>
