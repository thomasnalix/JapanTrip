<script lang="ts">
	import {
		Calendar,
		Cloud,
		CloudOff,
		Download,
		Trash2,
		Upload,
		UserCheck,
		X
	} from 'lucide-svelte';
	import { UI_ICONS } from '$lib/icons';
	import {
		TripDataSchema,
		type Author,
		type TripData,
		type TripSettings
	} from '$lib/schemas';
	import Button from './ui/Button.svelte';
	import FaIcon from './ui/FaIcon.svelte';
	import Input from './ui/Input.svelte';

	interface Props {
		open: boolean;
		mustPickAuthor: boolean;
		activeAuthor: Author | null;
		settings: TripSettings;
		tripData: TripData;
		matchedEnvKey: string | null;
		syncError: string | null;
		onSelectAuthor: (author: Author) => void;
		onSaveSettings: (settings: TripSettings) => void;
		onImportTripData: (data: TripData) => void;
		onPurgeClimateCache: () => Promise<number>;
		onClose: () => void;
	}

	let {
		open,
		mustPickAuthor,
		activeAuthor,
		settings,
		tripData,
		matchedEnvKey,
		syncError,
		onSelectAuthor,
		onSaveSettings,
		onImportTripData,
		onPurgeClimateCache,
		onClose
	}: Props = $props();

	let tripTitle = $state('');
	let startDate = $state('');
	let endDate = $state('');
	let importError = $state('');
	let purgeStatus = $state('');
	let purging = $state(false);
	let fileEl: HTMLInputElement | undefined = $state();

	$effect(() => {
		if (open) {
			tripTitle = settings.tripTitle;
			startDate = settings.startDate;
			endDate = settings.endDate;
			importError = '';
			purgeStatus = '';
		}
	});

	function handleSave() {
		if (endDate < startDate) return;
		onSaveSettings({
			tripTitle: tripTitle.trim() || 'Japon',
			startDate,
			endDate
		});
		if (activeAuthor) {
			onClose();
		}
	}

	function handleExport() {
		const blob = new Blob([JSON.stringify(tripData, null, 2)], {
			type: 'application/json'
		});
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `japon-trip-${new Date().toISOString().slice(0, 10)}.json`;
		a.click();
		URL.revokeObjectURL(url);
	}

	async function handleImport(file: File | undefined) {
		if (!file) return;
		importError = '';
		try {
			const text = await file.text();
			const parsed = TripDataSchema.safeParse(JSON.parse(text));
			if (!parsed.success) {
				importError = 'Fichier JSON invalide.';
				return;
			}
			onImportTripData(parsed.data);
			onClose();
		} catch {
			importError = 'Impossible de lire ce fichier JSON.';
		}
	}

	async function handlePurge() {
		purging = true;
		purgeStatus = '';
		try {
			const count = await onPurgeClimateCache();
			purgeStatus = `Cache serveur purgé (${count} clé(s) Redis + mémoire). Rechargement effectué.`;
		} catch {
			purgeStatus = 'Erreur lors de la purge du cache.';
		} finally {
			purging = false;
		}
	}
</script>

{#if open}
	<div
		role="dialog"
		aria-modal="true"
		tabindex="-1"
		onkeydown={(e) => {
			if (e.key === 'Escape' && !mustPickAuthor) onClose();
		}}
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
	>
		<div
			class="w-full max-w-md overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xl ring-1 ring-black/5"
		>
			<div class="flex items-center justify-between border-b border-border px-5 py-4">
				<h2 class="text-sm font-semibold tracking-tight text-foreground">
					{mustPickAuthor ? 'Bienvenue sur Japon' : 'Paramètres'}
				</h2>
				{#if !mustPickAuthor}
					<button
						type="button"
						onclick={onClose}
						class="cursor-pointer rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
						aria-label="Fermer"
					>
						<X class="h-4 w-4" />
					</button>
				{/if}
			</div>

			<div class="space-y-4 p-5">
				<!-- Author selector (cookie-backed, zero localStorage) -->
				<div class="space-y-2">
					<span class="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
						<UserCheck class="h-3.5 w-3.5" />
						Qui utilise cet appareil ? (cookie sécurisé)
					</span>
					<div class="grid grid-cols-2 gap-2.5">
						{#each ['Nell', 'Thomas'] as const as person (person)}
							{@const selected = activeAuthor === person}
							<button
								type="button"
								onclick={() => onSelectAuthor(person)}
								class="flex cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors {selected
									? 'border-primary bg-primary text-primary-foreground shadow-xs'
									: 'border-border bg-background text-foreground hover:bg-accent'}"
							>
								<FaIcon icon={UI_ICONS.user} class="text-xs" />
								<span>{person}</span>
							</button>
						{/each}
					</div>
				</div>

				<!-- Trip Dates & Title -->
				<div class="space-y-3 rounded-lg border border-border bg-muted/40 p-3.5">
					<div class="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
						<Calendar class="h-3.5 w-3.5" />
						Dates et titre
					</div>

					<div class="space-y-1">
						<label for="settings-title" class="text-[11px] font-medium text-muted-foreground">
							Titre
						</label>
						<Input id="settings-title" type="text" bind:value={tripTitle} class="h-8 text-sm" />
					</div>

					<div class="grid grid-cols-2 gap-2.5">
						<div class="space-y-1">
							<label for="settings-start" class="text-[11px] font-medium text-muted-foreground">
								Début
							</label>
							<Input id="settings-start" type="date" bind:value={startDate} class="h-8 text-xs" />
						</div>
						<div class="space-y-1">
							<label for="settings-end" class="text-[11px] font-medium text-muted-foreground">
								Fin
							</label>
							<Input
								id="settings-end"
								type="date"
								bind:value={endDate}
								min={startDate}
								class="h-8 text-xs"
							/>
						</div>
					</div>
				</div>

				<!-- Storage & Backup -->
				<div class="space-y-2.5 rounded-lg border border-border bg-muted/40 p-3.5 text-xs">
					<div class="flex items-center justify-between">
						<span class="flex items-center gap-1.5 font-medium text-foreground">
							{#if matchedEnvKey && !syncError}
								<Cloud class="h-4 w-4 text-emerald-600" />
								<span>Upstash Redis connecté ({matchedEnvKey})</span>
							{:else}
								<CloudOff class="h-4 w-4 text-primary" />
								<span>{syncError || 'Upstash Redis non configuré'}</span>
							{/if}
						</span>
					</div>

					<div class="flex gap-2">
						<Button variant="outline" size="sm" class="flex-1" onclick={handleExport}>
							<Download class="h-3.5 w-3.5" />
							Exporter JSON
						</Button>
						<Button variant="outline" size="sm" class="flex-1" onclick={() => fileEl?.click()}>
							<Upload class="h-3.5 w-3.5" />
							Importer JSON
						</Button>
						<input
							bind:this={fileEl}
							type="file"
							accept="application/json"
							class="hidden"
							onchange={(e) => void handleImport(e.currentTarget.files?.[0])}
						/>
					</div>
					{#if importError}
						<p class="text-[11px] text-primary">{importError}</p>
					{/if}

					<Button
						variant="outline"
						size="sm"
						class="w-full hover:bg-red-50 hover:text-primary"
						disabled={purging}
						onclick={handlePurge}
					>
						<Trash2 class="h-3.5 w-3.5" />
						{purging ? 'Purge en cours...' : 'Purger le cache météo & tourisme (Upstash)'}
					</Button>
					{#if purgeStatus}
						<p class="text-[11px] text-emerald-700">{purgeStatus}</p>
					{/if}
				</div>
			</div>

			<div class="border-t border-border bg-muted/30 px-5 py-3">
				<Button
					variant="default"
					class="w-full"
					disabled={!activeAuthor || endDate < startDate}
					onclick={handleSave}
				>
					{mustPickAuthor ? 'Commencer' : 'Enregistrer'}
				</Button>
			</div>
		</div>
	</div>
{/if}
