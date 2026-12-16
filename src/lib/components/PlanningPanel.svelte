<script lang="ts">
	import { ChevronDown, ChevronUp, Loader2, Plus } from 'lucide-svelte';
	import { WEATHER_LAYERS } from '$lib/climate-shared';
	import { LAYER_ICONS, STEP_ICONS } from '$lib/icons';
	import { formatFrenchDate } from '$lib/japan-bounds';
	import {
		STEP_TYPE_META,
		type ClimateDaySnapshot,
		type TripStep,
		type WeatherLayerType
	} from '$lib/schemas';
	import Badge from './ui/Badge.svelte';
	import Button from './ui/Button.svelte';
	import FaIcon from './ui/FaIcon.svelte';

	interface Props {
		steps: TripStep[];
		activeDate: string;
		activeLayer: WeatherLayerType | null;
		climateSnapshot: ClimateDaySnapshot | null;
		climateLoading: boolean;
		pickStepOnMap: boolean;
		onTogglePickStepOnMap: () => void;
		onSelectLayer: (layer: WeatherLayerType | null) => void;
		onRetryClimate?: () => void;
		onOpenNewStep: () => void;
		onSelectStep: (step: TripStep) => void;
	}

	let {
		steps,
		activeDate,
		activeLayer,
		climateSnapshot,
		climateLoading,
		pickStepOnMap,
		onTogglePickStepOnMap,
		onSelectLayer,
		onRetryClimate,
		onOpenNewStep,
		onSelectStep
	}: Props = $props();

	let stepsExpandedMobile = $state(false);
	const activeLayerMeta = $derived(activeLayer ? WEATHER_LAYERS[activeLayer] : null);
	const layerKeys = Object.keys(WEATHER_LAYERS) as WeatherLayerType[];

	const sourceDescription = $derived.by(() => {
		if (!climateSnapshot) return '';
		if (activeLayer === 'momiji') return '221 sous-zones — Observations JMA (かえでの紅葉日)';
		if (activeLayer === 'sakura') return '221 sous-zones — Observations JMA (2021–2026)';
		if (activeLayer === 'tourism') return '47 préfectures — Nuitées officielles JTA / e-Stat';
		if (climateSnapshot.source === 'forecast') return '221 sous-zones — Prévisions Open-Meteo';
		if (climateSnapshot.source === 'archive-10y') {
			return `221 sous-zones — Moyenne 5 ans ERA5 / Open-Meteo (${climateSnapshot.referenceYear - 4}–${climateSnapshot.referenceYear})`;
		}
		if (climateSnapshot.source === 'archive') {
			return `221 sous-zones — Historique Open-Meteo (${climateSnapshot.referenceYear})`;
		}
		return 'Open-Meteo indisponible (limite atteinte)';
	});
</script>

<div
	class="pointer-events-none fixed top-[54px] right-2.5 left-2.5 z-20 flex flex-col gap-2 sm:top-[64px] sm:right-auto sm:left-4 sm:w-[340px] sm:gap-2.5"
>
	<!-- Weather & Season Zoning Card -->
	<div
		class="pointer-events-auto rounded-xl border border-border bg-card/95 p-2.5 text-card-foreground shadow-md ring-1 ring-black/5 backdrop-blur-md sm:p-3.5"
	>
		<div class="mb-2 flex items-center justify-between">
			<span class="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
				Zonage météo & saisons
			</span>
			{#if climateLoading}
				<Loader2 class="h-3.5 w-3.5 animate-spin text-primary" />
			{/if}
		</div>

		<div class="grid grid-cols-3 gap-1.5 sm:grid-cols-2">
			{#each layerKeys as key (key)}
				{@const meta = WEATHER_LAYERS[key]}
				{@const active = activeLayer === key}
				<button
					type="button"
					onclick={() => onSelectLayer(active ? null : key)}
					class="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors sm:justify-start sm:px-2.5 sm:text-xs {active
						? 'border-primary bg-primary text-primary-foreground shadow-xs'
						: 'border-border bg-background text-foreground hover:bg-accent'}"
				>
					<FaIcon icon={LAYER_ICONS[key]} class="text-[11px]" />
					<span class="truncate">{meta.shortLabel}</span>
				</button>
			{/each}
		</div>

		{#if activeLayerMeta}
			<div class="mt-2.5 space-y-1.5 border-t border-border pt-2.5">
				<p class="hidden text-[11px] text-muted-foreground sm:block">
					{activeLayerMeta.description}
				</p>
				<div class="flex items-center justify-between gap-1">
					{#each activeLayerMeta.stops as stop (stop.label)}
						<div class="flex flex-1 flex-col items-center gap-1">
							<span
								class="h-1.5 w-full rounded-full sm:h-2"
								style="background-color: {stop.color};"
							></span>
							<span class="text-[9px] font-medium text-muted-foreground sm:text-[10px]">
								{stop.label}
							</span>
						</div>
					{/each}
				</div>
				{#if climateSnapshot}
					<div class="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
						<span class="truncate">{sourceDescription}</span>
						{#if climateSnapshot.source === 'normals' && onRetryClimate && !climateLoading}
							<button
								type="button"
								onclick={onRetryClimate}
								class="shrink-0 cursor-pointer font-medium text-primary underline"
							>
								Réessayer
							</button>
						{/if}
					</div>
				{/if}
			</div>
		{/if}
	</div>

	<!-- Major Trip Steps Card -->
	<div
		class="pointer-events-auto flex max-h-[38dvh] flex-col rounded-xl border border-border bg-card/95 text-card-foreground shadow-md ring-1 ring-black/5 backdrop-blur-md sm:max-h-[42vh]"
	>
		<div class="flex items-center justify-between px-3 py-2 sm:border-b sm:border-border sm:px-3.5 sm:py-2.5">
			<button
				type="button"
				onclick={() => (stepsExpandedMobile = !stepsExpandedMobile)}
				class="flex cursor-pointer items-center gap-1.5 text-xs font-semibold tracking-tight text-foreground sm:cursor-default"
			>
				<span>Grandes étapes ({steps.length})</span>
				<span class="text-muted-foreground sm:hidden">
					{#if stepsExpandedMobile}
						<ChevronUp class="h-3.5 w-3.5" />
					{:else}
						<ChevronDown class="h-3.5 w-3.5" />
					{/if}
				</span>
			</button>
			<div class="flex items-center gap-1.5">
				<Button
					variant={pickStepOnMap ? 'default' : 'secondary'}
					size="xs"
					onclick={onTogglePickStepOnMap}
					title="Cliquer sur la carte pour placer une étape"
				>
					{pickStepOnMap ? 'Clic actif...' : 'Pointer'}
				</Button>
				<Button variant="default" size="xs" onclick={onOpenNewStep}>
					<Plus class="h-3.5 w-3.5" />
					Étape
				</Button>
			</div>
		</div>

		<div
			class="thin-scroll flex-1 space-y-1.5 overflow-y-auto border-t border-border p-2.5 sm:border-t-0 {stepsExpandedMobile
				? 'block'
				: 'hidden sm:block'}"
		>
			{#if steps.length === 0}
				<p class="px-2 py-4 text-center text-xs text-muted-foreground">
					Ajoutez vos vols internes, trains, hôtels et étapes clés pour tracer l’itinéraire.
				</p>
			{:else}
				{#each steps as step (step.id)}
					{@const meta = STEP_TYPE_META[step.type]}
					{@const isToday =
						step.date === activeDate ||
						Boolean(step.endDate && activeDate >= step.date && activeDate <= step.endDate)}
					<button
						type="button"
						onclick={() => onSelectStep(step)}
						class="flex w-full cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors {isToday
							? 'border-primary bg-red-50/50'
							: 'border-border bg-background hover:bg-accent/60'}"
					>
						<span
							class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs text-white shadow-2xs"
							style="background-color: {meta.color};"
						>
							<FaIcon icon={STEP_ICONS[step.type]} />
						</span>
						<div class="min-w-0 flex-1">
							<div class="flex items-center justify-between gap-1.5">
								<span class="truncate text-xs font-semibold text-foreground">{step.title}</span>
								<Badge variant={step.booked ? 'success' : 'secondary'} class="shrink-0 text-[10px]">
									{step.booked ? 'Réservé' : 'À réserver'}
								</Badge>
							</div>
							<div class="truncate text-[11px] text-muted-foreground">
								{step.fromName}{step.toName ? ` → ${step.toName}` : ''}
							</div>
							<div class="mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground tabular-nums">
								<span>{formatFrenchDate(step.date)}</span>
								{#if step.bookingRef}<span>• {step.bookingRef}</span>{/if}
								{#if step.price}<span>• {step.price}</span>{/if}
							</div>
						</div>
					</button>
				{/each}
			{/if}
		</div>
	</div>
</div>
