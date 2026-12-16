<script lang="ts">
	import {
		CalendarClock,
		ChevronLeft,
		ChevronRight,
		Coins,
		ExternalLink,
		History,
		ImagePlus,
		Link2,
		MapPin,
		Move,
		Plus,
		Search,
		Star,
		Trash2,
		Upload,
		X
	} from 'lucide-svelte';
	import { untrack } from 'svelte';
	import { CATEGORY_ICONS } from '$lib/icons';
	import { compressImageFile } from '$lib/image-utils';
	import { formatDateTimeFr } from '$lib/japan-bounds';
	import {
		CATEGORIES,
		CATEGORY_META,
		MAX_ACTIVITY_LINKS,
		MAX_ACTIVITY_PHOTOS,
		type Activity,
		type ActivityLink,
		type Author,
		type Category,
		type SearchPlaceResult
	} from '$lib/schemas';
	import SearchPlaceBar from './SearchPlaceBar.svelte';
	import Badge from './ui/Badge.svelte';
	import Button from './ui/Button.svelte';
	import FaIcon from './ui/FaIcon.svelte';

	interface Props {
		activity: Activity;
		isNew: boolean;
		activeAuthor: Author;
		isRepositioning: boolean;
		onToggleReposition: () => void;
		onFocusLocation: (lat: number, lng: number) => void;
		onSave: (updated: Activity, closeAfter?: boolean) => void;
		onDelete: (id: string) => void;
		onClose: () => void;
	}

	let {
		activity,
		isNew,
		activeAuthor,
		isRepositioning,
		onToggleReposition,
		onFocusLocation,
		onSave,
		onDelete,
		onClose
	}: Props = $props();

	let draft = $state<Activity>(untrack(() => ({ ...activity })));
	let trackedKey = $state('');
	let photoIdx = $state(0);
	let photoUrlInput = $state('');
	let showPhotoInput = $state(false);
	let uploadingPhoto = $state(false);

	let linkLabel = $state('');
	let linkUrl = $state('');
	let linkError = $state('');
	let showHistory = $state(false);
	let showLocationSearch = $state(false);
	let savedToast = $state(false);

	let fileInputEl: HTMLInputElement | undefined = $state();
	let descEl: HTMLTextAreaElement | undefined = $state();
	let noteEl: HTMLTextAreaElement | undefined = $state();
	let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;

	function autoResize(el: HTMLTextAreaElement | undefined) {
		if (!el) return;
		el.style.height = 'auto';
		el.style.height = `${el.scrollHeight}px`;
	}

	$effect(() => {
		const key = `${activity.id}:${isNew}`;
		if (key !== trackedKey) {
			trackedKey = key;
			draft = { ...activity };
			photoIdx = 0;
			showPhotoInput = false;
			showLocationSearch = false;
			linkError = '';
			requestAnimationFrame(() => {
				autoResize(descEl);
				autoResize(noteEl);
			});
		} else if (activity.lat !== draft.lat || activity.lng !== draft.lng) {
			// Sync coordinates if moved on map externally (drag or relocate click)
			draft = {
				...draft,
				lat: activity.lat,
				lng: activity.lng,
				updatedAt: activity.updatedAt,
				updatedBy: activity.updatedBy,
				history: activity.history
			};
		}
	});

	$effect(() => {
		return () => {
			if (autoSaveTimer) clearTimeout(autoSaveTimer);
		};
	});

	function updateField(patch: Partial<Activity>, summary: string, immediate = false) {
		const now = new Date().toISOString();
		const next: Activity = {
			...draft,
			...patch,
			updatedBy: activeAuthor,
			updatedAt: now
		};
		draft = next;

		if (!isNew) {
			if (autoSaveTimer) clearTimeout(autoSaveTimer);
			const commit = () => {
				const withHistory: Activity = {
					...next,
					history: [
						...next.history.slice(-14),
						{ author: activeAuthor, action: 'updated', at: now, summary }
					]
				};
				draft = withHistory;
				onSave(withHistory, false);
				savedToast = true;
				setTimeout(() => (savedToast = false), 1400);
			};
			if (immediate) {
				commit();
			} else {
				autoSaveTimer = setTimeout(commit, 550);
			}
		}
	}

	function handleAddLink() {
		linkError = '';
		if (draft.links.length >= MAX_ACTIVITY_LINKS) {
			linkError = `Maximum ${MAX_ACTIVITY_LINKS} liens atteint.`;
			return;
		}
		let rawUrl = linkUrl.trim();
		if (!rawUrl) return;
		if (!/^https?:\/\//i.test(rawUrl)) {
			rawUrl = `https://${rawUrl}`;
		}
		try {
			const parsed = new URL(rawUrl);
			const label = linkLabel.trim() || parsed.hostname.replace(/^www\./, '') || 'Lien';
			const nextLink: ActivityLink = {
				id: crypto.randomUUID(),
				label: label.slice(0, 80),
				url: parsed.toString()
			};
			updateField({ links: [...draft.links, nextLink] }, 'Lien ajouté', true);
			linkLabel = '';
			linkUrl = '';
		} catch {
			linkError = 'URL invalide (ex: https://tabelog.com/...)';
		}
	}

	function handleDeleteLink(linkId: string) {
		updateField(
			{ links: draft.links.filter((l) => l.id !== linkId) },
			'Lien supprimé',
			true
		);
	}

	function handleAddPhotoUrl() {
		const url = photoUrlInput.trim();
		if (!url || draft.photos.length >= MAX_ACTIVITY_PHOTOS) return;
		const nextPhotos = [...draft.photos, url];
		updateField({ photos: nextPhotos }, 'Photo ajoutée', true);
		photoIdx = nextPhotos.length - 1;
		photoUrlInput = '';
		showPhotoInput = false;
	}

	async function handleFileUpload(files: FileList | File[] | null) {
		if (!files || files.length === 0) return;
		uploadingPhoto = true;
		try {
			const remaining = MAX_ACTIVITY_PHOTOS - draft.photos.length;
			const toProcess = Array.from(files).slice(0, remaining);
			if (toProcess.length === 0) return;
			const compressed = await Promise.all(toProcess.map((f) => compressImageFile(f)));
			const nextPhotos = [...draft.photos, ...compressed];
			updateField({ photos: nextPhotos }, 'Photo ajoutée', true);
			photoIdx = nextPhotos.length - 1;
			showPhotoInput = false;
		} finally {
			uploadingPhoto = false;
		}
	}

	function handlePaste(e: ClipboardEvent) {
		if (draft.photos.length >= MAX_ACTIVITY_PHOTOS) return;
		const items = Array.from(e.clipboardData?.items ?? []);
		const imageFiles = items
			.filter((item) => item.type.startsWith('image/'))
			.map((item) => item.getAsFile())
			.filter((f): f is File => f !== null);

		if (imageFiles.length > 0) {
			e.preventDefault();
			void handleFileUpload(imageFiles);
		}
	}

	function handleRemoveCurrentPhoto() {
		if (draft.photos.length === 0) return;
		const nextPhotos = draft.photos.filter((_, i) => i !== photoIdx);
		updateField({ photos: nextPhotos }, 'Photo supprimée', true);
		photoIdx = Math.max(0, Math.min(photoIdx, nextPhotos.length - 1));
	}

	const catMeta = $derived(CATEGORY_META[draft.category]);
	const safePhotoIdx = $derived(Math.min(photoIdx, Math.max(0, draft.photos.length - 1)));
</script>

<aside
	onpaste={handlePaste}
	class="pointer-events-auto fixed right-0 bottom-0 z-40 flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-border bg-card pb-[env(safe-area-inset-bottom)] text-card-foreground shadow-xl ring-1 ring-black/5 md:top-24 md:right-4 md:bottom-4 md:max-h-none md:w-[410px] md:rounded-xl md:pb-0"
>
	<div class="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-zinc-300 md:hidden"></div>

	<!-- Header -->
	<div class="flex items-center justify-between border-b border-border px-4 py-3">
		<div class="flex items-center gap-2">
			<span
				class="flex h-7 w-7 items-center justify-center rounded-md text-xs"
				style="background-color: {catMeta.softBg}; color: {catMeta.color};"
			>
				<FaIcon icon={CATEGORY_ICONS[draft.category]} />
			</span>
			<span class="text-xs font-semibold text-muted-foreground">
				{isNew ? 'Nouvelle activité' : catMeta.label}
			</span>
			{#if savedToast}
				<Badge variant="success">Enregistré</Badge>
			{/if}
		</div>

		<div class="flex items-center gap-1">
			{#if !isNew}
				<button
					type="button"
					onclick={() => onDelete(draft.id)}
					class="cursor-pointer rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-red-50 hover:text-primary"
					title="Supprimer cette activité"
				>
					<Trash2 class="h-4 w-4" />
				</button>
			{/if}
			<button
				type="button"
				onclick={onClose}
				class="cursor-pointer rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
				title="Fermer"
			>
				<X class="h-4 w-4" />
			</button>
		</div>
	</div>

	<!-- Scrollable body -->
	<div class="thin-scroll flex-1 space-y-4 overflow-y-auto p-4">
		<!-- Photo Carousel -->
		<div class="overflow-hidden rounded-lg border border-border bg-muted/40">
			{#if draft.photos.length > 0}
				<div class="relative h-44 w-full bg-zinc-900">
					<img
						src={draft.photos[safePhotoIdx]}
						alt={draft.name}
						class="h-full w-full object-cover"
					/>
					{#if draft.photos.length > 1}
						<button
							type="button"
							onclick={() =>
								(photoIdx = (safePhotoIdx - 1 + draft.photos.length) % draft.photos.length)}
							class="absolute top-1/2 left-2 -translate-y-1/2 cursor-pointer rounded-full bg-black/50 p-1.5 text-white backdrop-blur-xs transition hover:bg-black/70"
							aria-label="Photo précédente"
						>
							<ChevronLeft class="h-4 w-4" />
						</button>
						<button
							type="button"
							onclick={() => (photoIdx = (safePhotoIdx + 1) % draft.photos.length)}
							class="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-full bg-black/50 p-1.5 text-white backdrop-blur-xs transition hover:bg-black/70"
							aria-label="Photo suivante"
						>
							<ChevronRight class="h-4 w-4" />
						</button>
					{/if}
					<div
						class="absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/45 px-2 py-1 backdrop-blur-xs"
					>
						{#each draft.photos as _, idx (idx)}
							<button
								type="button"
								onclick={() => (photoIdx = idx)}
								class="h-1.5 cursor-pointer rounded-full transition {idx === safePhotoIdx
									? 'w-4 bg-white'
									: 'w-1.5 bg-white/50'}"
								aria-label="Photo {idx + 1}"
							></button>
						{/each}
					</div>
					<button
						type="button"
						onclick={handleRemoveCurrentPhoto}
						class="absolute top-2 right-2 cursor-pointer rounded-full bg-black/55 p-1.5 text-white transition hover:bg-primary"
						title="Retirer cette photo"
					>
						<Trash2 class="h-3.5 w-3.5" />
					</button>
				</div>
			{:else}
				<div class="flex h-20 flex-col items-center justify-center gap-1 text-xs text-muted-foreground">
					<ImagePlus class="h-4 w-4" />
					<span>Ctrl+V pour coller une image, ou importer</span>
				</div>
			{/if}

			<!-- Add photo bar -->
			<div class="border-t border-border bg-background px-3 py-2">
				{#if !showPhotoInput}
					<div class="flex items-center justify-between gap-2">
						<span class="text-[11px] text-muted-foreground tabular-nums">
							{draft.photos.length}/{MAX_ACTIVITY_PHOTOS} • Ctrl+V pour coller
						</span>
						<div class="flex items-center gap-1.5">
							<Button
								variant="outline"
								size="xs"
								disabled={uploadingPhoto || draft.photos.length >= MAX_ACTIVITY_PHOTOS}
								onclick={() => fileInputEl?.click()}
							>
								<Upload class="h-3 w-3" />
								{uploadingPhoto ? 'Compression...' : 'Importer'}
							</Button>
							<button
								type="button"
								disabled={draft.photos.length >= MAX_ACTIVITY_PHOTOS}
								onclick={() => (showPhotoInput = true)}
								class="flex h-7 cursor-pointer items-center gap-1 rounded-md bg-primary/10 px-2.5 text-[11px] font-medium text-primary transition-colors hover:bg-primary/15 disabled:pointer-events-none disabled:opacity-40"
							>
								<Plus class="h-3 w-3" />
								URL
							</button>
						</div>
					</div>
				{:else}
					<div class="flex items-center gap-1.5">
						<input
							type="url"
							bind:value={photoUrlInput}
							onkeydown={(e) => e.key === 'Enter' && handleAddPhotoUrl()}
							placeholder="https://... (lien direct vers une image)"
							class="h-7 flex-1 rounded-md border border-input bg-background px-2.5 text-xs focus-visible:border-ring focus-visible:outline-none"
						/>
						<Button variant="default" size="xs" onclick={handleAddPhotoUrl}>OK</Button>
						<button
							type="button"
							onclick={() => (showPhotoInput = false)}
							class="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-accent"
						>
							<X class="h-3.5 w-3.5" />
						</button>
					</div>
				{/if}
				<input
					bind:this={fileInputEl}
					type="file"
					accept="image/*"
					multiple
					class="hidden"
					onchange={(e) => {
						void handleFileUpload(e.currentTarget.files);
						e.currentTarget.value = '';
					}}
				/>
			</div>
		</div>

		<!-- Name & Description -->
		<div class="space-y-2">
			<input
				type="text"
				value={draft.name}
				oninput={(e) => updateField({ name: e.currentTarget.value }, 'Titre modifié')}
				placeholder="Nom de l'activité"
				class="flex h-9 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-semibold text-foreground shadow-2xs focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
			/>
			<textarea
				bind:this={descEl}
				rows={4}
				value={draft.description}
				oninput={(e) => {
					autoResize(e.currentTarget);
					updateField({ description: e.currentTarget.value }, 'Description modifiée');
				}}
				placeholder="Adresse ou description détaillée..."
				class="min-h-[96px] w-full resize-none overflow-hidden rounded-md border border-input bg-background px-3 py-2 text-xs leading-relaxed text-foreground shadow-2xs focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
			></textarea>
		</div>

		<!-- Location & Relocate -->
		<div class="space-y-2 rounded-lg border border-border bg-muted/40 p-2.5">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<span class="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground tabular-nums">
					<MapPin class="h-3.5 w-3.5 text-primary" />
					{draft.lat.toFixed(4)}, {draft.lng.toFixed(4)}
				</span>
				<div class="flex items-center gap-1.5">
					<Button
						variant={isRepositioning ? 'default' : 'outline'}
						size="xs"
						onclick={onToggleReposition}
						title="Cliquer sur la carte pour déplacer ce point (ou glisser le marqueur)"
					>
						<Move class="h-3 w-3" />
						<span>{isRepositioning ? 'Cliquer sur la carte...' : 'Déplacer'}</span>
					</Button>
					<Button
						variant="outline"
						size="xs"
						onclick={() => (showLocationSearch = !showLocationSearch)}
					>
						<Search class="h-3 w-3" />
						<span>Chercher</span>
					</Button>
				</div>
			</div>

			{#if showLocationSearch}
				<SearchPlaceBar
					compact
					placeholder="Rechercher la nouvelle adresse..."
					onSelectPlace={(place: SearchPlaceResult) => {
						updateField(
							{
								lat: place.lat,
								lng: place.lng,
								address: place.address
							},
							'Localisation modifiée',
							true
						);
						onFocusLocation(place.lat, place.lng);
						showLocationSearch = false;
					}}
				/>
			{/if}
		</div>

		<!-- Category selector -->
		<div class="space-y-1.5">
			<span class="text-[11px] font-medium text-muted-foreground">Catégorie</span>
			<div class="flex flex-wrap gap-1.5">
				{#each CATEGORIES as cat (cat.id)}
					{@const selected = draft.category === cat.id}
					<button
						type="button"
						onclick={() =>
							updateField(
								{ category: cat.id as Category },
								`Catégorie: ${cat.label}`,
								true
							)}
						class="flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-colors {selected
							? 'border-transparent text-white shadow-xs'
							: 'border-border bg-background text-foreground hover:bg-accent'}"
						style={selected ? `background-color: ${cat.color};` : ''}
					>
						<FaIcon icon={CATEGORY_ICONS[cat.id]} class="text-[11px]" />
						<span>{cat.label}</span>
					</button>
				{/each}
			</div>
		</div>

		<!-- Rating 0 to 5 -->
		<div class="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2.5">
			<span class="flex items-center gap-1.5 text-xs font-medium text-foreground">
				<Star class="h-3.5 w-3.5 text-primary" />
				Note
			</span>
			<div class="flex items-center gap-1">
				{#each [0, 1, 2, 3, 4, 5] as val (val)}
					{@const active = Math.round(draft.rating) === val}
					<button
						type="button"
						onclick={() => updateField({ rating: val }, `Note: ${val}/5`, true)}
						class="h-7 w-7 cursor-pointer rounded-md border text-xs font-semibold tabular-nums transition-colors {active
							? 'border-transparent text-white shadow-xs'
							: 'border-border bg-background text-foreground hover:bg-accent'}"
						style={active ? `background-color: ${catMeta.color};` : ''}
					>
						{val}
					</button>
				{/each}
			</div>
		</div>

		<!-- Custom Note -->
		<div class="space-y-1">
			<label for="act-note" class="text-[11px] font-medium text-muted-foreground">
				Notes personnelles
			</label>
			<textarea
				id="act-note"
				bind:this={noteEl}
				rows={4}
				value={draft.note}
				oninput={(e) => {
					autoResize(e.currentTarget);
					updateField({ note: e.currentTarget.value }, 'Note modifiée');
				}}
				placeholder="Horaires, conseils, plat à goûter..."
				class="min-h-[96px] w-full resize-none overflow-hidden rounded-md border border-input bg-background px-3 py-2 text-xs leading-relaxed text-foreground shadow-2xs focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
			></textarea>
		</div>

		<!-- Price & Ideal period -->
		<div class="grid grid-cols-2 gap-2.5">
			<div class="space-y-1">
				<label for="act-price" class="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
					<Coins class="h-3 w-3" />
					Prix (optionnel)
				</label>
				<input
					id="act-price"
					type="text"
					value={draft.price ?? ''}
					oninput={(e) => updateField({ price: e.currentTarget.value }, 'Prix modifié')}
					placeholder="ex: ~2 000 ¥"
					class="flex h-8 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs shadow-2xs focus-visible:border-ring focus-visible:outline-none"
				/>
			</div>

			<div class="space-y-1">
				<label for="act-period" class="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
					<CalendarClock class="h-3 w-3" />
					Période idéale
				</label>
				<input
					id="act-period"
					type="text"
					value={draft.idealPeriod ?? ''}
					oninput={(e) =>
						updateField({ idealPeriod: e.currentTarget.value }, 'Période idéale modifiée')}
					placeholder="ex: Mi-nov, Matin"
					class="flex h-8 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs shadow-2xs focus-visible:border-ring focus-visible:outline-none"
				/>
			</div>
		</div>

		<!-- Optional ideal date range -->
		<div class="grid grid-cols-2 gap-2.5">
			<div class="space-y-1">
				<label for="act-start" class="text-[10px] font-medium text-muted-foreground">
					Date idéale début (opt.)
				</label>
				<input
					id="act-start"
					type="date"
					value={draft.idealStartDate ?? ''}
					oninput={(e) =>
						updateField(
							{ idealStartDate: e.currentTarget.value || undefined },
							'Date idéale modifiée',
							true
						)}
					class="flex h-8 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs shadow-2xs focus-visible:border-ring focus-visible:outline-none"
				/>
			</div>
			<div class="space-y-1">
				<label for="act-end" class="text-[10px] font-medium text-muted-foreground">
					Date idéale fin (opt.)
				</label>
				<input
					id="act-end"
					type="date"
					value={draft.idealEndDate ?? ''}
					oninput={(e) =>
						updateField(
							{ idealEndDate: e.currentTarget.value || undefined },
							'Date idéale modifiée',
							true
						)}
					class="flex h-8 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs shadow-2xs focus-visible:border-ring focus-visible:outline-none"
				/>
			</div>
		</div>

		<!-- Links (max 10) -->
		<div class="space-y-2 rounded-lg border border-border bg-muted/40 p-3">
			<div class="flex items-center justify-between">
				<span class="flex items-center gap-1.5 text-xs font-medium text-foreground">
					<Link2 class="h-3.5 w-3.5 text-muted-foreground" />
					Liens ({draft.links.length}/{MAX_ACTIVITY_LINKS})
				</span>
			</div>

			{#if draft.links.length > 0}
				<div class="space-y-1.5">
					{#each draft.links as link (link.id)}
						<div
							class="flex items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs"
						>
							<a
								href={link.url}
								target="_blank"
								rel="noopener noreferrer"
								class="flex min-w-0 flex-1 items-center gap-1.5 font-medium text-primary hover:underline"
							>
								<ExternalLink class="h-3 w-3 shrink-0" />
								<span class="truncate">{link.label}</span>
							</a>
							<button
								type="button"
								onclick={() => handleDeleteLink(link.id)}
								class="cursor-pointer rounded-md p-1 text-muted-foreground transition-colors hover:bg-red-50 hover:text-primary"
								title="Supprimer ce lien"
							>
								<Trash2 class="h-3.5 w-3.5" />
							</button>
						</div>
					{/each}
				</div>
			{/if}

			{#if draft.links.length < MAX_ACTIVITY_LINKS}
				<div class="space-y-1.5 pt-1">
					<div class="flex gap-1.5">
						<input
							type="text"
							bind:value={linkLabel}
							placeholder="Titre"
							class="h-8 w-1/3 rounded-md border border-input bg-background px-2 py-1 text-xs focus-visible:border-ring focus-visible:outline-none"
						/>
						<input
							type="url"
							bind:value={linkUrl}
							onkeydown={(e) => e.key === 'Enter' && handleAddLink()}
							placeholder="https://..."
							class="h-8 flex-1 rounded-md border border-input bg-background px-2 py-1 text-xs focus-visible:border-ring focus-visible:outline-none"
						/>
						<Button variant="secondary" size="xs" class="h-8 bg-zinc-900 text-white hover:bg-zinc-800" onclick={handleAddLink}>
							+
						</Button>
					</div>
					{#if linkError}
						<p class="text-[11px] text-primary">{linkError}</p>
					{/if}
				</div>
			{/if}
		</div>

		<!-- Author & Edit History -->
		<div class="rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-[11px] text-muted-foreground">
			<div class="flex items-center justify-between">
				<div>
					<div>
						Créé par <strong class="text-foreground">{draft.createdBy}</strong> le{' '}
						{formatDateTimeFr(draft.createdAt)}
					</div>
					<div>
						Modifié par <strong class="text-foreground">{draft.updatedBy}</strong> le{' '}
						{formatDateTimeFr(draft.updatedAt)}
					</div>
				</div>
				{#if draft.history.length > 0}
					<Button variant="outline" size="xs" onclick={() => (showHistory = !showHistory)}>
						<History class="h-3 w-3" />
						{draft.history.length}
					</Button>
				{/if}
			</div>

			{#if showHistory && draft.history.length > 0}
				<div class="mt-2 max-h-28 space-y-1 overflow-y-auto border-t border-border pt-2">
					{#each [...draft.history].reverse() as h, i (i)}
						<div class="flex justify-between text-[10px]">
							<span>
								<strong class="text-foreground">{h.author}</strong> — {h.summary ||
									(h.action === 'created' ? 'Création' : 'Modification')}
							</span>
							<span class="tabular-nums">{formatDateTimeFr(h.at)}</span>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	</div>

	<!-- Footer CTA for new activity -->
	{#if isNew}
		<div class="border-t border-border bg-muted/30 p-3">
			<Button
				variant="default"
				class="w-full"
				disabled={!draft.name.trim()}
				onclick={() =>
					onSave(
						{
							...draft,
							name: draft.name.trim(),
							history: [
								{
									author: activeAuthor,
									action: 'created',
									at: new Date().toISOString(),
									summary: 'Création'
								}
							]
						},
						true
					)}
			>
				Ajouter l’activité sur la carte
			</Button>
		</div>
	{/if}
</aside>
