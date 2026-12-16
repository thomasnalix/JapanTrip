<script lang="ts">
	import type { IconDefinition } from '@fortawesome/free-solid-svg-icons';
	import { getFaSvgParts } from '$lib/icons';
	import { cn } from '$lib/utils';

	interface Props {
		icon: IconDefinition;
		class?: string;
		style?: string;
	}

	let { icon, class: className = '', style = '' }: Props = $props();

	const parts = $derived(getFaSvgParts(icon));
</script>

<svg
	viewBox="0 0 {parts.width} {parts.height}"
	fill="currentColor"
	aria-hidden="true"
	class={cn('inline-block h-[1em] w-[1em] shrink-0 align-middle', className)}
	{style}
>
	<path d={parts.path} />
</svg>
