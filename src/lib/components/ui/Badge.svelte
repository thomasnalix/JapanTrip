<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cn } from '$lib/utils';

	type Variant = 'default' | 'secondary' | 'outline' | 'destructive' | 'success';

	interface Props {
		variant?: Variant;
		class?: string;
		children?: Snippet;
	}

	let { variant = 'secondary', class: className = '', children }: Props = $props();

	const variantClasses: Record<Variant, string> = {
		default: 'border-transparent bg-primary text-primary-foreground',
		secondary: 'border-transparent bg-secondary text-secondary-foreground',
		outline: 'border-border bg-background text-foreground',
		destructive: 'border-red-200 bg-red-50 text-primary',
		success: 'border-emerald-200 bg-emerald-50 text-emerald-700'
	};
</script>

<span
	class={cn(
		'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors',
		variantClasses[variant],
		className
	)}
>
	{@render children?.()}
</span>
