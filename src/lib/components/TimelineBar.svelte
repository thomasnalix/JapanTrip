<script lang="ts">
	import { Calendar, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-svelte';
	import { formatFrenchDate } from '$lib/japan-bounds';
	import type { TripStep } from '$lib/schemas';
	import Badge from './ui/Badge.svelte';

	interface Props {
		days: string[];
		activeIndex: number;
		onChangeIndex: (index: number) => void;
		steps?: TripStep[];
	}

	let { days, activeIndex, onChangeIndex, steps = [] }: Props = $props();

	let playing = $state(false);

	const safeIdx = $derived(Math.min(Math.max(0, activeIndex), Math.max(0, days.length - 1)));
	const currentDay = $derived(days[safeIdx] ?? '');
	const stepDates = $derived(new Set(steps.map((s) => s.date)));

	$effect(() => {
		if (!playing || days.length <= 1) return;
		const interval = setInterval(() => {
			onChangeIndex(safeIdx + 1 >= days.length ? 0 : safeIdx + 1);
		}, 950);
		return () => clearInterval(interval);
	});
</script>

{#if days.length > 0}
	<div
		class="pointer-events-auto mx-auto flex w-full max-w-2xl flex-col gap-1.5 rounded-xl border border-border bg-card/95 px-3 py-2 text-card-foreground shadow-md ring-1 ring-black/5 backdrop-blur-md sm:px-4 sm:py-2.5"
	>
		<div class="flex items-center justify-between gap-2 text-xs">
			<div class="flex min-w-0 items-center gap-1.5 font-medium sm:gap-2">
				<Calendar class="h-3.5 w-3.5 shrink-0 text-primary" />
				<span class="shrink-0 font-semibold tabular-nums">J{safeIdx + 1}/{days.length}</span>
				<Badge variant="secondary" class="truncate capitalize">
					{formatFrenchDate(currentDay, true)}
				</Badge>
			</div>

			<div class="flex items-center gap-1">
				<button
					type="button"
					onclick={() => {
						playing = false;
						onChangeIndex(Math.max(0, safeIdx - 1));
					}}
					disabled={safeIdx === 0}
					class="cursor-pointer rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-35"
					title="Jour précédent"
				>
					<ChevronLeft class="h-4 w-4" />
				</button>
				<button
					type="button"
					onclick={() => (playing = !playing)}
					disabled={days.length <= 1}
					class="flex cursor-pointer items-center gap-1 rounded-md bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary transition-colors hover:bg-primary/15 disabled:pointer-events-none disabled:opacity-40"
					title={playing ? 'Pause' : 'Animer la timeline'}
				>
					{#if playing}
						<Pause class="h-3 w-3" />
					{:else}
						<Play class="h-3 w-3" />
					{/if}
					<span class="hidden sm:inline">{playing ? 'Pause' : 'Lire'}</span>
				</button>
				<button
					type="button"
					onclick={() => {
						playing = false;
						onChangeIndex(Math.min(days.length - 1, safeIdx + 1));
					}}
					disabled={safeIdx >= days.length - 1}
					class="cursor-pointer rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-35"
					title="Jour suivant"
				>
					<ChevronRight class="h-4 w-4" />
				</button>
			</div>
		</div>

		<div class="relative flex items-center">
			<input
				type="range"
				min={0}
				max={Math.max(0, days.length - 1)}
				value={safeIdx}
				oninput={(e) => {
					playing = false;
					onChangeIndex(Number(e.currentTarget.value));
				}}
				class="h-2 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-primary sm:h-1.5"
				aria-label="Curseur temporel du voyage"
			/>
		</div>

		{#if days.length > 1}
			<div class="flex items-center justify-between text-[10px] text-muted-foreground tabular-nums">
				<span>{formatFrenchDate(days[0])}</span>
				<div class="flex items-center gap-1">
					{#each days as d, i (d)}
						{#if stepDates.has(d)}
							<button
								type="button"
								onclick={() => {
									playing = false;
									onChangeIndex(i);
								}}
								title="Étape le {formatFrenchDate(d)}"
								class="h-1.5 w-1.5 cursor-pointer rounded-full transition-transform {i === safeIdx
									? 'scale-125 bg-primary'
									: 'bg-zinc-400 hover:bg-zinc-600'}"
							></button>
						{/if}
					{/each}
				</div>
				<span>{formatFrenchDate(days[days.length - 1])}</span>
			</div>
		{/if}
	</div>
{/if}
