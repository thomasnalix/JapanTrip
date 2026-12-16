<script lang="ts">
	import { AlertTriangle } from 'lucide-svelte';
	import Button from './ui/Button.svelte';

	interface Props {
		open: boolean;
		title: string;
		description: string;
		onConfirm: () => void;
		onCancel: () => void;
	}

	let { open, title, description, onConfirm, onCancel }: Props = $props();
</script>

{#if open}
	<div
		role="dialog"
		aria-modal="true"
		tabindex="-1"
		class="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
		onkeydown={(e) => {
			if (e.key === 'Escape') onCancel();
		}}
		onclick={(e) => {
			if (e.target === e.currentTarget) onCancel();
		}}
	>
		<div
			class="w-full max-w-sm rounded-xl border border-border bg-card p-6 text-card-foreground shadow-lg ring-1 ring-black/5"
		>
			<div class="flex items-start gap-3.5">
				<div
					class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-primary"
				>
					<AlertTriangle class="h-4 w-4" />
				</div>
				<div class="min-w-0 flex-1">
					<h3 class="text-sm font-semibold tracking-tight text-foreground">{title}</h3>
					<p class="mt-1.5 text-xs leading-relaxed text-muted-foreground">
						{description}
					</p>
				</div>
			</div>

			<div class="mt-6 flex items-center justify-end gap-2">
				<Button variant="outline" size="sm" onclick={onCancel}>Annuler</Button>
				<Button variant="destructive" size="sm" onclick={onConfirm}>Supprimer</Button>
			</div>
		</div>
	</div>
{/if}
