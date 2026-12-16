<script lang="ts">
	import { CheckCircle2, MapPin, Trash2, X } from 'lucide-svelte';
	import { untrack } from 'svelte';
	import { STEP_ICONS } from '$lib/icons';
	import {
		STEP_TYPES,
		STEP_TYPE_META,
		type Author,
		type SearchPlaceResult,
		type TripStep,
		type TripStepType
	} from '$lib/schemas';
	import SearchPlaceBar from './SearchPlaceBar.svelte';
	import Button from './ui/Button.svelte';
	import FaIcon from './ui/FaIcon.svelte';
	import Input from './ui/Input.svelte';

	interface Props {
		step: TripStep;
		isNew: boolean;
		activeAuthor: Author;
		onSave: (step: TripStep) => void;
		onDelete: (id: string) => void;
		onClose: () => void;
	}

	let { step, isNew, activeAuthor, onSave, onDelete, onClose }: Props = $props();

	let draft = $state<TripStep>(untrack(() => ({ ...step })));

	$effect(() => {
		draft = { ...step };
	});

	const typeMeta = $derived(STEP_TYPE_META[draft.type]);

	function handleSelectFrom(place: SearchPlaceResult) {
		draft = {
			...draft,
			fromName: place.name,
			fromLat: place.lat,
			fromLng: place.lng,
			title: draft.title || place.name
		};
	}

	function handleSelectTo(place: SearchPlaceResult) {
		draft = {
			...draft,
			toName: place.name,
			toLat: place.lat,
			toLng: place.lng
		};
	}

	function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (!draft.title.trim() || !draft.fromName.trim()) return;
		const now = new Date().toISOString();
		onSave({
			...draft,
			title: draft.title.trim(),
			fromName: draft.fromName.trim(),
			toName: typeMeta.hasRoute ? draft.toName?.trim() : undefined,
			toLat: typeMeta.hasRoute ? draft.toLat : undefined,
			toLng: typeMeta.hasRoute ? draft.toLng : undefined,
			updatedBy: activeAuthor,
			updatedAt: now
		});
	}
</script>

<div
	role="dialog"
	aria-modal="true"
	tabindex="-1"
	class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
	onkeydown={(e) => {
		if (e.key === 'Escape') onClose();
	}}
	onclick={(e) => {
		if (e.target === e.currentTarget) onClose();
	}}
>
	<form
		onsubmit={handleSubmit}
		class="flex max-h-[90vh] w-full max-w-lg flex-col rounded-xl border border-border bg-card text-card-foreground shadow-xl ring-1 ring-black/5"
	>
		<!-- Header -->
		<div class="flex shrink-0 items-center justify-between border-b border-border px-5 py-3.5">
			<h2 class="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
				<FaIcon icon={STEP_ICONS[draft.type]} style="color: {typeMeta.color};" />
				<span>{isNew ? 'Nouvelle étape' : 'Modifier l’étape'}</span>
			</h2>
			<div class="flex items-center gap-1">
				{#if !isNew}
					<button
						type="button"
						onclick={() => onDelete(draft.id)}
						class="cursor-pointer rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-red-50 hover:text-primary"
						title="Supprimer cette étape"
					>
						<Trash2 class="h-4 w-4" />
					</button>
				{/if}
				<button
					type="button"
					onclick={onClose}
					class="cursor-pointer rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
					aria-label="Fermer"
				>
					<X class="h-4 w-4" />
				</button>
			</div>
		</div>

		<!-- Body -->
		<div class="thin-scroll flex-1 space-y-4 overflow-y-auto p-5">
			<div class="flex flex-wrap gap-1.5">
				{#each STEP_TYPES as st (st.id)}
					{@const selected = draft.type === st.id}
					<button
						type="button"
						onclick={() => (draft = { ...draft, type: st.id as TripStepType })}
						class="flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors {selected
							? 'border-transparent text-white shadow-xs'
							: 'border-border bg-background text-foreground hover:bg-accent'}"
						style={selected ? `background-color: ${st.color};` : ''}
					>
						<FaIcon icon={STEP_ICONS[st.id]} class="text-[11px]" />
						<span>{st.label}</span>
					</button>
				{/each}
			</div>

			<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
				<div class="space-y-1 sm:col-span-2">
					<label for="step-title" class="text-[11px] font-medium text-muted-foreground">
						Titre de l’étape *
					</label>
					<Input
						id="step-title"
						type="text"
						required
						bind:value={draft.title}
						placeholder="ex: Shinkansen Tokyo → Kyoto, Vol ANA Sapporo..."
					/>
				</div>

				<div class="space-y-1">
					<label for="step-date" class="text-[11px] font-medium text-muted-foreground">
						Date *
					</label>
					<Input id="step-date" type="date" required bind:value={draft.date} class="h-8 text-xs" />
				</div>

				<div class="space-y-1">
					<label for="step-enddate" class="text-[11px] font-medium text-muted-foreground">
						Date de fin (opt.)
					</label>
					<input
						id="step-enddate"
						type="date"
						value={draft.endDate ?? ''}
						min={draft.date}
						oninput={(e) => (draft = { ...draft, endDate: e.currentTarget.value || undefined })}
						class="flex h-8 w-full rounded-md border border-input bg-background px-3 py-1 text-xs text-foreground shadow-2xs transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
					/>
				</div>
			</div>

			<!-- Origin -->
			<div class="space-y-2 rounded-lg border border-border bg-muted/40 p-3">
				<span class="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
					<MapPin class="h-3.5 w-3.5 text-primary" />
					{typeMeta.hasRoute ? 'Lieu de départ *' : 'Lieu / Ville *'}
				</span>
				<SearchPlaceBar
					compact
					placeholder="Rechercher une gare, aéroport, ville..."
					onSelectPlace={handleSelectFrom}
				/>
				<div class="flex items-center gap-2 text-xs">
					<Input
						type="text"
						required
						bind:value={draft.fromName}
						placeholder="Nom du lieu"
						class="h-8 text-xs"
					/>
					<span class="shrink-0 text-[10px] text-muted-foreground tabular-nums">
						{draft.fromLat.toFixed(2)}, {draft.fromLng.toFixed(2)}
					</span>
				</div>
			</div>

			<!-- Destination -->
			{#if typeMeta.hasRoute}
				<div class="space-y-2 rounded-lg border border-border bg-muted/40 p-3">
					<div class="flex items-center justify-between">
						<span class="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
							<MapPin class="h-3.5 w-3.5 text-foreground" />
							Lieu d’arrivée
						</span>
						{#if draft.toName}
							<button
								type="button"
								onclick={() =>
									(draft = {
										...draft,
										toName: undefined,
										toLat: undefined,
										toLng: undefined
									})}
								class="cursor-pointer text-[11px] text-muted-foreground hover:text-primary"
							>
								Effacer
							</button>
						{/if}
					</div>
					<SearchPlaceBar
						compact
						placeholder="Rechercher la destination..."
						onSelectPlace={handleSelectTo}
					/>
					<div class="flex items-center gap-2 text-xs">
						<input
							type="text"
							value={draft.toName ?? ''}
							oninput={(e) => (draft = { ...draft, toName: e.currentTarget.value })}
							placeholder="Ville / aéroport / gare d'arrivée"
							class="flex h-8 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground shadow-2xs focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
						/>
						{#if draft.toLat !== undefined && draft.toLng !== undefined}
							<span class="shrink-0 text-[10px] text-muted-foreground tabular-nums">
								{draft.toLat.toFixed(2)}, {draft.toLng.toFixed(2)}
							</span>
						{/if}
					</div>
				</div>
			{/if}

			<div class="grid grid-cols-2 gap-2.5">
				<div class="space-y-1">
					<label for="step-ref" class="text-[11px] font-medium text-muted-foreground">
						Référence / N° vol ou train
					</label>
					<input
						id="step-ref"
						type="text"
						value={draft.bookingRef ?? ''}
						oninput={(e) => (draft = { ...draft, bookingRef: e.currentTarget.value })}
						placeholder="ex: JL503, Nozomi 24"
						class="flex h-8 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground shadow-2xs focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
					/>
				</div>
				<div class="space-y-1">
					<label for="step-price" class="text-[11px] font-medium text-muted-foreground">
						Prix
					</label>
					<input
						id="step-price"
						type="text"
						value={draft.price ?? ''}
						oninput={(e) => (draft = { ...draft, price: e.currentTarget.value })}
						placeholder="ex: 14 170 ¥"
						class="flex h-8 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground shadow-2xs focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
					/>
				</div>
			</div>

			<button
				type="button"
				onclick={() => (draft = { ...draft, booked: !draft.booked })}
				class="flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-colors {draft.booked
					? 'border-emerald-200 bg-emerald-50 text-emerald-800'
					: 'border-border bg-background text-muted-foreground hover:bg-accent'}"
			>
				<span class="flex items-center gap-2">
					<CheckCircle2 class="h-4 w-4" />
					{draft.booked ? 'Réservation confirmée' : 'Pas encore réservé'}
				</span>
				<span class="text-[11px] underline">Changer</span>
			</button>

			<div class="space-y-1">
				<label for="step-note" class="text-[11px] font-medium text-muted-foreground">Notes</label>
				<textarea
					id="step-note"
					rows={3}
					bind:value={draft.note}
					placeholder="Heure de départ, bagages, terminal..."
					class="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground shadow-2xs focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
				></textarea>
			</div>
		</div>

		<!-- Footer -->
		<div class="shrink-0 border-t border-border bg-muted/30 px-5 py-3">
			<Button type="submit" variant="default" class="w-full">Enregistrer</Button>
		</div>
	</form>
</div>
