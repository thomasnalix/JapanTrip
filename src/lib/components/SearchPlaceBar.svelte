<script lang="ts">
	import { Loader2, MapPin, Search, X } from 'lucide-svelte';
	import { CATEGORY_ICONS } from '$lib/icons';
	import { isInsideJapan } from '$lib/japan-bounds';
	import { CATEGORY_META, type SearchPlaceResult } from '$lib/schemas';
	import FaIcon from './ui/FaIcon.svelte';

	interface Props {
		placeholder?: string;
		onSelectPlace: (place: SearchPlaceResult) => void;
		compact?: boolean;
	}

	let {
		placeholder = 'Rechercher un lieu au Japon (ex: Fukiage Onsen, Kyoto...)',
		onSelectPlace,
		compact = false
	}: Props = $props();

	let query = $state('');
	let results = $state<SearchPlaceResult[]>([]);
	let loading = $state(false);
	let open = $state(false);
	let containerEl: HTMLDivElement | undefined = $state();

	$effect(() => {
		const handleClickOutside = (e: MouseEvent) => {
			if (containerEl && !containerEl.contains(e.target as Node)) {
				open = false;
			}
		};
		document.addEventListener('mousedown', handleClickOutside);
		return () => document.removeEventListener('mousedown', handleClickOutside);
	});

	$effect(() => {
		const trimmed = query.trim();
		if (trimmed.length < 2) {
			results = [];
			loading = false;
			return;
		}

		const coordMatch = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(trimmed);
		if (coordMatch) {
			const lat = Number(coordMatch[1]);
			const lng = Number(coordMatch[2]);
			if (isInsideJapan(lat, lng)) {
				results = [
					{
						id: `coords-${lat}-${lng}`,
						name: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
						description: 'Coordonnées GPS exactes (Japon)',
						address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
						lat,
						lng,
						suggestedCategory: 'other'
					}
				];
				open = true;
				loading = false;
				return;
			}
		}

		const controller = new AbortController();
		const timer = setTimeout(async () => {
			loading = true;
			try {
				const res = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}`, {
					signal: controller.signal
				});
				if (res.ok) {
					const json = (await res.json()) as { results?: SearchPlaceResult[] };
					results = json.results ?? [];
					open = true;
				}
			} catch {
				// Ignore abort / transient errors
			} finally {
				loading = false;
			}
		}, 300);

		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});
</script>

<div bind:this={containerEl} class="relative w-full">
	<div
		class="flex items-center gap-2 rounded-lg border border-input bg-card/95 shadow-sm ring-1 ring-black/5 backdrop-blur-md transition focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20 {compact
			? 'h-8 px-2.5'
			: 'h-9 px-3'}"
	>
		{#if loading}
			<Loader2 class="h-4 w-4 shrink-0 animate-spin text-primary" />
		{:else}
			<Search class="h-4 w-4 shrink-0 text-muted-foreground" />
		{/if}
		<input
			type="text"
			bind:value={query}
			onfocus={() => results.length > 0 && (open = true)}
			{placeholder}
			class="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
		/>
		{#if query}
			<button
				type="button"
				onclick={() => {
					query = '';
					results = [];
					open = false;
				}}
				class="rounded-md p-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
				aria-label="Effacer"
			>
				<X class="h-3.5 w-3.5" />
			</button>
		{/if}
	</div>

	{#if open && results.length > 0}
		<div
			class="thin-scroll absolute right-0 left-0 z-50 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-black/5"
		>
			{#each results as place (place.id)}
				{@const meta = CATEGORY_META[place.suggestedCategory]}
				<button
					type="button"
					onclick={() => {
						onSelectPlace(place);
						open = false;
						query = '';
					}}
					class="flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-accent"
				>
					<span
						class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs"
						style="background-color: {meta.softBg}; color: {meta.color};"
					>
						<FaIcon icon={CATEGORY_ICONS[place.suggestedCategory]} />
					</span>
					<div class="min-w-0 flex-1">
						<div class="truncate text-sm font-medium text-foreground">{place.name}</div>
						<div class="truncate text-xs text-muted-foreground">
							{place.description || place.address}
						</div>
					</div>
					<MapPin class="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
				</button>
			{/each}
		</div>
	{/if}

	{#if open && !loading && query.trim().length >= 2 && results.length === 0}
		<div
			class="absolute right-0 left-0 z-50 mt-1.5 rounded-xl border border-border bg-popover px-4 py-3 text-xs text-muted-foreground shadow-lg ring-1 ring-black/5"
		>
			Aucun lieu trouvé au Japon pour « {query.trim()} ». Essayez un nom plus court ou cliquez sur
			la carte.
		</div>
	{/if}
</div>
