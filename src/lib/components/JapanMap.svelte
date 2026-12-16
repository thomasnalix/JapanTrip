<script lang="ts">
	import maplibregl from 'maplibre-gl';
	import { LocateFixed, Minus, Plus } from 'lucide-svelte';
	import { untrack } from 'svelte';
	import {
		formatGuestNights,
		formatLayerPill,
		getLayerColor,
		interpolateClimateAt
	} from '$lib/climate-shared';
	import { CATEGORY_ICONS, getFaSvgParts, STEP_ICONS } from '$lib/icons';
	import {
		isInsideJapan,
		JAPAN_CENTER,
		JAPAN_INITIAL_BOUNDS,
		JAPAN_MAX_BOUNDS
	} from '$lib/japan-bounds';
	import { getWarmJapanMapStyle } from '$lib/map-style';
	import {
		CATEGORY_META,
		STEP_TYPE_META,
		type Activity,
		type ClimateDaySnapshot,
		type TripStep,
		type WeatherLayerType
	} from '$lib/schemas';
	import Badge from './ui/Badge.svelte';

	export type AppMode = 'activities' | 'planning';

	export interface MapFocusTarget {
		lat: number;
		lng: number;
		zoom?: number;
		nonce: number;
	}

	interface PrefectureFeature {
		type: 'Feature';
		properties: {
			id: number;
			name: string;
			centroidLat?: number;
			centroidLng?: number;
			color?: string;
			valueLabel?: string;
			details?: string;
		};
		geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
	}

	interface PrefectureCollection {
		type: 'FeatureCollection';
		features: PrefectureFeature[];
	}

	interface Props {
		mode: AppMode;
		activities: Activity[];
		selectedActivityId: string | null;
		steps: TripStep[];
		activeDate: string;
		activeLayer: WeatherLayerType | null;
		climateSnapshot: ClimateDaySnapshot | null;
		pickMode: boolean;
		pickBannerText?: string;
		focusTarget: MapFocusTarget | null;
		onMapClickCoordinates: (lat: number, lng: number) => void;
		onSelectActivity: (activity: Activity) => void;
		onMoveActivity?: (id: string, lat: number, lng: number) => void;
		onSelectStep: (step: TripStep) => void;
	}

	let {
		mode,
		activities,
		selectedActivityId,
		steps,
		activeDate,
		activeLayer,
		climateSnapshot,
		pickMode,
		pickBannerText,
		focusTarget,
		onMapClickCoordinates,
		onSelectActivity,
		onMoveActivity,
		onSelectStep
	}: Props = $props();

	const ZONING_SOURCE_ID = 'japan-zoning-source';
	const ZONING_FILL_LAYER_ID = 'japan-zoning-fill';
	const ZONING_LINE_LAYER_ID = 'japan-zoning-line';
	const ROUTES_SOURCE_ID = 'trip-routes-source';
	const ROUTES_LAYER_ID = 'trip-routes-layer';
	const ROUTES_HIT_LAYER_ID = 'trip-routes-hit-layer';

	let containerEl: HTMLDivElement | undefined = $state();
	let mapInstance = $state<maplibregl.Map | null>(null);
	let mapReady = $state(false);
	let prefectures = $state<PrefectureCollection | null>(null);
	let hoveredZone = $state<{
		name: string;
		valueLabel: string;
		details: string;
	} | null>(null);

	let activityMarkers: maplibregl.Marker[] = [];
	let stepMarkers: maplibregl.Marker[] = [];

	/** Pick the largest outer ring in MultiPolygon so archipelagos use their main landmass centroid. */
	function computePolygonCentroid(
		geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon
	): [number, number] {
		let ring: number[][] | undefined;
		if (geometry.type === 'Polygon') {
			ring = geometry.coordinates[0];
		} else {
			let bestLen = 0;
			for (const poly of geometry.coordinates) {
				const candidate = poly[0];
				if (candidate && candidate.length > bestLen) {
					bestLen = candidate.length;
					ring = candidate;
				}
			}
		}
		if (!ring || ring.length === 0) return [138, 36];
		let sumLng = 0;
		let sumLat = 0;
		for (const pt of ring) {
			sumLng += pt[0];
			sumLat += pt[1];
		}
		return [sumLng / ring.length, sumLat / ring.length];
	}

	function buildRouteGeometry(
		from: [number, number],
		to: [number, number],
		curved: boolean
	): { coordinates: [number, number][]; midpoint: [number, number] } {
		if (!curved) {
			return {
				coordinates: [from, to],
				midpoint: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
			};
		}

		const dx = to[0] - from[0];
		const dy = to[1] - from[1];
		const dist = Math.hypot(dx, dy) || 1;
		let nx = -dy / dist;
		let ny = dx / dist;
		if (ny < 0) {
			nx = -nx;
			ny = -ny;
		}
		const offset = Math.min(2.6, Math.max(0.35, dist * 0.22));
		const ctrl: [number, number] = [
			(from[0] + to[0]) / 2 + nx * offset,
			(from[1] + to[1]) / 2 + ny * offset
		];

		const segments = 32;
		const coordinates: [number, number][] = [];
		for (let i = 0; i <= segments; i++) {
			const t = i / segments;
			const inv = 1 - t;
			const lng = inv * inv * from[0] + 2 * inv * t * ctrl[0] + t * t * to[0];
			const lat = inv * inv * from[1] + 2 * inv * t * ctrl[1] + t * t * to[1];
			coordinates.push([lng, lat]);
		}
		return { coordinates, midpoint: coordinates[Math.floor(segments / 2)] };
	}

	function createActivityMarkerElement(
		activity: Activity,
		isSelected: boolean,
		matchesTimelineDate: boolean
	): HTMLButtonElement {
		const meta = CATEGORY_META[activity.category];
		const fa = getFaSvgParts(CATEGORY_ICONS[activity.category]);
		const ratio = Math.max(0, Math.min(1, activity.rating / 5));
		const radius = 16;
		const circumference = 2 * Math.PI * radius;
		const dashOffset = circumference * (1 - ratio);

		const btn = document.createElement('button');
		btn.type = 'button';
		btn.title = `${activity.name} (${activity.rating}/5)`;
		btn.className = 'group relative flex items-center justify-center outline-none';
		btn.style.width = '40px';
		btn.style.height = '40px';
		btn.style.cursor = 'pointer';
		btn.style.transform = isSelected ? 'scale(1.2)' : 'scale(1)';
		btn.style.transition = 'transform 140ms ease';

		const ringColor = activity.rating > 0 ? meta.color : '#D4D4D8';
		const trackColor = '#E4E4E7';

		btn.innerHTML = `
      <svg width="40" height="40" viewBox="0 0 40 40" style="filter: drop-shadow(0 2px 5px rgba(9,9,11,0.22));">
        <circle cx="20" cy="20" r="18" fill="#FFFFFF" />
        <circle cx="20" cy="20" r="${radius}" fill="none" stroke="${trackColor}" stroke-width="3.4" />
        <circle
          cx="20" cy="20" r="${radius}"
          fill="none"
          stroke="${ringColor}"
          stroke-width="3.4"
          stroke-linecap="round"
          stroke-dasharray="${circumference.toFixed(2)}"
          stroke-dashoffset="${dashOffset.toFixed(2)}"
          transform="rotate(-90 20 20)"
        />
        ${
					isSelected
						? `<circle cx="20" cy="20" r="19" fill="none" stroke="#09090B" stroke-width="1.5" />`
						: ''
				}
        <svg x="12.5" y="12.5" width="15" height="15" viewBox="0 0 ${fa.width} ${fa.height}">
          <path d="${fa.path}" fill="${meta.color}" />
        </svg>
      </svg>
      ${
				matchesTimelineDate
					? `<span title="Période idéale" style="position:absolute;top:0;right:0;width:9px;height:9px;border-radius:9999px;background:#C83228;border:2px solid #FFFFFF;"></span>`
					: ''
			}
    `;
		return btn;
	}

	function createStepLabelElement(step: TripStep, isToday: boolean): HTMLButtonElement {
		const meta = STEP_TYPE_META[step.type];
		const fa = getFaSvgParts(STEP_ICONS[step.type]);
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.title = `Cliquer pour modifier : ${step.title} (${step.date})`;
		btn.style.cursor = 'pointer';
		btn.className =
			'flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-white shadow-md transition hover:scale-105';
		btn.style.backgroundColor = meta.color;
		btn.style.border = isToday ? '2px solid #FFFFFF' : '1px solid rgba(255,255,255,0.85)';
		btn.style.boxShadow = isToday
			? '0 0 0 2px #C83228, 0 4px 10px rgba(0,0,0,0.25)'
			: '0 2px 6px rgba(0,0,0,0.22)';
		btn.innerHTML = `
      <svg width="11" height="11" viewBox="0 0 ${fa.width} ${fa.height}" style="flex-shrink:0;">
        <path d="${fa.path}" fill="#FFFFFF" />
      </svg>
      <span style="max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${step.title}</span>
    `;
		return btn;
	}

	function createEndpointDotElement(color: string, title: string): HTMLButtonElement {
		const dot = document.createElement('button');
		dot.type = 'button';
		dot.title = title;
		dot.style.width = '10px';
		dot.style.height = '10px';
		dot.style.borderRadius = '9999px';
		dot.style.backgroundColor = color;
		dot.style.border = '2px solid #FFFFFF';
		dot.style.boxShadow = '0 1px 4px rgba(0,0,0,0.3)';
		dot.style.cursor = 'pointer';
		return dot;
	}

	// Load GeoJSON prefectures once
	$effect(() => {
		import('$lib/japan-prefectures.json')
			.then((mod) => {
				const geo = mod.default as PrefectureCollection;
				prefectures = {
					type: 'FeatureCollection',
					features: geo.features.map((f) => {
						const [cLng, cLat] = computePolygonCentroid(f.geometry);
						return {
							...f,
							properties: {
								...f.properties,
								centroidLat: cLat,
								centroidLng: cLng
							}
						};
					})
				};
			})
			.catch(() => {});
	});

	// Initialize MapLibre GL once
	$effect(() => {
		if (!containerEl) return;
		const el = containerEl;
		let disposed = false;
		let map: maplibregl.Map | null = null;

		(async () => {
			const style = await getWarmJapanMapStyle();
			if (disposed) return;

			map = new maplibregl.Map({
				container: el,
				style,
				center: JAPAN_CENTER,
				zoom: 4.8,
				minZoom: 4.3,
				maxZoom: 18,
				maxBounds: JAPAN_MAX_BOUNDS,
				pitchWithRotate: false,
				dragRotate: false
			});

			map.on('load', () => {
				if (disposed || !map) return;

				map.fitBounds(JAPAN_INITIAL_BOUNDS, {
					padding: { top: 96, bottom: 105, left: 32, right: 32 },
					duration: 0
				});

				const firstSymbolId = map.getStyle().layers?.find((l) => l.type === 'symbol')?.id;

				map.addSource(ZONING_SOURCE_ID, {
					type: 'geojson',
					data: { type: 'FeatureCollection', features: [] }
				});
				map.addLayer(
					{
						id: ZONING_FILL_LAYER_ID,
						type: 'fill',
						source: ZONING_SOURCE_ID,
						paint: {
							'fill-color': ['get', 'color'],
							'fill-opacity': 0.58
						}
					},
					firstSymbolId
				);
				map.addLayer(
					{
						id: ZONING_LINE_LAYER_ID,
						type: 'line',
						source: ZONING_SOURCE_ID,
						paint: {
							'line-color': '#FFFFFF',
							'line-width': 1,
							'line-opacity': 0.85
						}
					},
					firstSymbolId
				);

				map.addSource(ROUTES_SOURCE_ID, {
					type: 'geojson',
					data: { type: 'FeatureCollection', features: [] }
				});
				map.addLayer({
					id: ROUTES_LAYER_ID,
					type: 'line',
					source: ROUTES_SOURCE_ID,
					layout: {
						'line-cap': 'round',
						'line-join': 'round'
					},
					paint: {
						'line-color': ['get', 'color'],
						'line-width': ['case', ['get', 'isToday'], 4, 2.6],
						'line-opacity': ['case', ['get', 'reached'], 0.95, 0.45],
						'line-dasharray': [
							'case',
							['get', 'dashed'],
							['literal', [2.2, 1.5]],
							['literal', [1, 0]]
						]
					}
				});

				map.addLayer({
					id: ROUTES_HIT_LAYER_ID,
					type: 'line',
					source: ROUTES_SOURCE_ID,
					paint: {
						'line-color': '#000000',
						'line-width': 18,
						'line-opacity': 0.01
					}
				});

				map.on('click', ROUTES_HIT_LAYER_ID, (e) => {
					if (untrack(() => pickMode)) return;
					const stepId = e.features?.[0]?.properties?.stepId as string | undefined;
					if (!stepId) return;
					const found = untrack(() => steps).find((s) => s.id === stepId);
					if (found) onSelectStep(found);
				});

				map.on('mouseenter', ROUTES_HIT_LAYER_ID, () => {
					if (!untrack(() => pickMode) && map) {
						map.getCanvas().style.cursor = 'pointer';
					}
				});
				map.on('mouseleave', ROUTES_HIT_LAYER_ID, () => {
					if (map) {
						map.getCanvas().style.cursor = untrack(() => pickMode) ? 'crosshair' : '';
					}
				});

				map.on('mousemove', ZONING_FILL_LAYER_ID, (e) => {
					const props = e.features?.[0]?.properties as
						| { name?: string; valueLabel?: string; details?: string }
						| undefined;
					if (props?.name && props.valueLabel) {
						hoveredZone = {
							name: props.name,
							valueLabel: props.valueLabel,
							details: props.details ?? ''
						};
					}
				});
				map.on('click', ZONING_FILL_LAYER_ID, (e) => {
					if (untrack(() => pickMode)) return;
					const props = e.features?.[0]?.properties as
						| { name?: string; valueLabel?: string; details?: string }
						| undefined;
					if (props?.name && props.valueLabel) {
						hoveredZone = {
							name: props.name,
							valueLabel: props.valueLabel,
							details: props.details ?? ''
						};
					}
				});
				map.on('mouseleave', ZONING_FILL_LAYER_ID, () => {
					hoveredZone = null;
				});

				mapReady = true;
			});

			map.on('click', (e) => {
				if (!untrack(() => pickMode)) return;
				const { lat, lng } = e.lngLat;
				if (!isInsideJapan(lat, lng)) return;
				onMapClickCoordinates(lat, lng);
			});

			mapInstance = map;
		})();

		return () => {
			disposed = true;
			mapReady = false;
			map?.remove();
			mapInstance = null;
		};
	});

	// Cursor for pickMode
	$effect(() => {
		const map = mapInstance;
		const ready = mapReady;
		const picking = pickMode;
		if (!ready || !map) return;
		map.getCanvas().style.cursor = picking ? 'crosshair' : '';
	});

	// Fly to focusTarget
	$effect(() => {
		const map = mapInstance;
		const ready = mapReady;
		const target = focusTarget;
		if (!ready || !map || !target) return;
		map.flyTo({
			center: [target.lng, target.lat],
			zoom: target.zoom ?? Math.max(map.getZoom(), 12.5),
			duration: 900
		});
	});

	// Sync activity markers
	$effect(() => {
		const map = mapInstance;
		const ready = mapReady;
		const currentMode = mode;
		const currentActivities = activities;
		const currentSelectedId = selectedActivityId;
		const currentDate = activeDate;

		activityMarkers.forEach((m) => m.remove());
		activityMarkers = [];

		if (!ready || !map || currentMode !== 'activities') return;

		for (const act of currentActivities) {
			const matchesTimeline = Boolean(
				act.idealStartDate &&
					act.idealEndDate &&
					currentDate >= act.idealStartDate &&
					currentDate <= act.idealEndDate
			);
			const isSelected = act.id === currentSelectedId;
			const el = createActivityMarkerElement(act, isSelected, matchesTimeline);
			if (isSelected) {
				el.title = `${act.name} — glisser pour déplacer`;
			}
			el.addEventListener('click', (ev) => {
				ev.stopPropagation();
				onSelectActivity(act);
			});

			const marker = new maplibregl.Marker({
				element: el,
				anchor: 'center',
				draggable: isSelected
			})
				.setLngLat([act.lng, act.lat])
				.addTo(map);

			if (isSelected) {
				marker.on('dragend', () => {
					const ll = marker.getLngLat();
					if (isInsideJapan(ll.lat, ll.lng)) {
						onMoveActivity?.(act.id, ll.lat, ll.lng);
					} else {
						marker.setLngLat([act.lng, act.lat]);
					}
				});
			}

			activityMarkers.push(marker);
		}
	});

	// Sync Trip Planning routes
	$effect(() => {
		const map = mapInstance;
		const ready = mapReady;
		const currentMode = mode;
		const currentSteps = steps;
		const currentDate = activeDate;

		stepMarkers.forEach((m) => m.remove());
		stepMarkers = [];

		if (!ready || !map) return;
		const routeSource = map.getSource(ROUTES_SOURCE_ID) as
			| maplibregl.GeoJSONSource
			| undefined;

		if (currentMode !== 'planning') {
			routeSource?.setData({ type: 'FeatureCollection', features: [] });
			return;
		}

		const routeFeatures: GeoJSON.Feature<GeoJSON.LineString>[] = [];

		for (const step of currentSteps) {
			const meta = STEP_TYPE_META[step.type];
			const isToday =
				step.date === currentDate ||
				Boolean(step.endDate && currentDate >= step.date && currentDate <= step.endDate);
			const reached = step.date <= currentDate;

			const hasDestination =
				meta.hasRoute && step.toLat !== undefined && step.toLng !== undefined;

			if (hasDestination) {
				const isFlight = step.type === 'flight';
				const { coordinates, midpoint } = buildRouteGeometry(
					[step.fromLng, step.fromLat],
					[step.toLng!, step.toLat!],
					isFlight
				);

				routeFeatures.push({
					type: 'Feature',
					properties: {
						stepId: step.id,
						color: meta.color,
						isToday,
						reached,
						dashed: isFlight || step.type === 'ferry'
					},
					geometry: {
						type: 'LineString',
						coordinates
					}
				});

				const fromDot = createEndpointDotElement(meta.color, step.fromName);
				fromDot.addEventListener('click', (ev) => {
					ev.stopPropagation();
					onSelectStep(step);
				});
				stepMarkers.push(
					new maplibregl.Marker({ element: fromDot, anchor: 'center' })
						.setLngLat([step.fromLng, step.fromLat])
						.addTo(map)
				);

				const toDot = createEndpointDotElement(meta.color, step.toName || step.title);
				toDot.addEventListener('click', (ev) => {
					ev.stopPropagation();
					onSelectStep(step);
				});
				stepMarkers.push(
					new maplibregl.Marker({ element: toDot, anchor: 'center' })
						.setLngLat([step.toLng!, step.toLat!])
						.addTo(map)
				);

				const midLabel = createStepLabelElement(step, isToday);
				midLabel.addEventListener('click', (ev) => {
					ev.stopPropagation();
					onSelectStep(step);
				});
				stepMarkers.push(
					new maplibregl.Marker({ element: midLabel, anchor: 'center' })
						.setLngLat(midpoint)
						.addTo(map)
				);
			} else {
				const el = createStepLabelElement(step, isToday);
				el.addEventListener('click', (ev) => {
					ev.stopPropagation();
					onSelectStep(step);
				});
				stepMarkers.push(
					new maplibregl.Marker({ element: el, anchor: 'center' })
						.setLngLat([step.fromLng, step.fromLat])
						.addTo(map)
				);
			}
		}

		routeSource?.setData({
			type: 'FeatureCollection',
			features: routeFeatures
		});
	});

	// Sync 47-prefecture regional zoning choropleth
	$effect(() => {
		const map = mapInstance;
		const ready = mapReady;
		const currentMode = mode;
		const layer = activeLayer;
		const snapshot = climateSnapshot;
		const prefs = prefectures;

		if (!ready || !map) return;
		const zoningSource = map.getSource(ZONING_SOURCE_ID) as
			| maplibregl.GeoJSONSource
			| undefined;

		if (currentMode !== 'planning' || !layer || !snapshot || !prefs) {
			hoveredZone = null;
			zoningSource?.setData({ type: 'FeatureCollection', features: [] });
			return;
		}

		const features: PrefectureFeature[] = prefs.features.map((f) => {
			const cLat = f.properties.centroidLat ?? 36;
			const cLng = f.properties.centroidLng ?? 138;
			const prefBase = f.properties.name.replace(/ \([^)]+\)$/, '');
			const prefGuests = snapshot.guestNightsByPrefecture?.[prefBase];
			const val = interpolateClimateAt(cLat, cLng, snapshot.stations, prefGuests);
			const color = getLayerColor(layer, val);
			const valueLabel = formatLayerPill(layer, val);
			const details = `Min ${val.tempMinC}°C / Max ${val.tempMaxC}°C • Neige ${val.snowfallCm}cm • Pluie ${val.precipitationMm}mm • Sakura ${val.sakuraScore}% • ${formatGuestNights(val.guestNights)} nuitées/mois`;

			return {
				...f,
				properties: {
					...f.properties,
					color,
					valueLabel,
					details
				}
			};
		});

		zoningSource?.setData({
			type: 'FeatureCollection',
			features: features as unknown as GeoJSON.Feature[]
		});
	});

	function handleResetJapanView() {
		mapInstance?.fitBounds(JAPAN_INITIAL_BOUNDS, {
			padding: { top: 96, bottom: 105, left: 32, right: 32 },
			duration: 750
		});
	}
</script>

<div class="relative h-full w-full">
	<div bind:this={containerEl} class="h-full w-full"></div>

	{#if pickMode}
		<div
			class="pointer-events-none fixed top-24 left-1/2 z-30 -translate-x-1/2 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground shadow-md"
		>
			{pickBannerText || 'Cliquez sur la carte du Japon pour placer le point'}
		</div>
	{/if}

	{#if mode === 'planning' && hoveredZone}
		<div
			class="pointer-events-auto fixed right-14 bottom-24 left-2.5 z-20 rounded-xl border border-border bg-card/95 px-3.5 py-2.5 text-card-foreground shadow-md ring-1 ring-black/5 backdrop-blur-md sm:top-[64px] sm:right-4 sm:bottom-auto sm:left-auto"
		>
			<div class="flex items-center justify-between gap-2 text-xs font-semibold">
				<span class="truncate">{hoveredZone.name}</span>
				<div class="flex items-center gap-1.5">
					<Badge variant="destructive" class="shrink-0 tabular-nums">
						{hoveredZone.valueLabel}
					</Badge>
					<button
						type="button"
						onclick={() => (hoveredZone = null)}
						class="cursor-pointer text-muted-foreground hover:text-foreground sm:hidden"
						aria-label="Fermer"
					>
						×
					</button>
				</div>
			</div>
			<div class="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
				{hoveredZone.details}
			</div>
		</div>
	{/if}

	<div class="fixed right-2.5 bottom-24 z-20 flex flex-col gap-1.5 sm:right-4 sm:bottom-28">
		<button
			type="button"
			onclick={() => mapInstance?.zoomIn({ duration: 220 })}
			class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-border bg-card/95 text-foreground shadow-sm ring-1 ring-black/5 backdrop-blur-md transition-colors hover:bg-accent"
			title="Zoomer"
		>
			<Plus class="h-4 w-4" />
		</button>
		<button
			type="button"
			onclick={() => mapInstance?.zoomOut({ duration: 220 })}
			class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-border bg-card/95 text-foreground shadow-sm ring-1 ring-black/5 backdrop-blur-md transition-colors hover:bg-accent"
			title="Dézoomer"
		>
			<Minus class="h-4 w-4" />
		</button>
		<button
			type="button"
			onclick={handleResetJapanView}
			class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-border bg-card/95 text-primary shadow-sm ring-1 ring-black/5 backdrop-blur-md transition-colors hover:bg-accent"
			title="Vue complète du Japon"
		>
			<LocateFixed class="h-4 w-4" />
		</button>
	</div>
</div>
