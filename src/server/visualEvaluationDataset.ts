/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Visual Imagination — Structured 560-Prompt Visual Evaluation & Regression Dataset
 * Covers 8 domains (70 curated prompts each = 560 total) with expected objects, attributes,
 * spatial constraints, lighting, and perspective expectations for automated Vision-Critic evaluation.
 */

export type VisualCategory =
  | 'objects_products'
  | 'animals_humans'
  | 'vehicles_buildings'
  | 'nature_landscapes'
  | 'science_technology'
  | 'multi_object'
  | 'realistic_environments'
  | 'artistic_cinematic';

export type VisualStyleMode = 'photorealistic' | 'cinematic' | 'artistic' | '3d' | 'illustration';

export interface VisualEvaluationSample {
  id: string;
  category: VisualCategory;
  categoryLabel: string;
  prompt: string;
  recommendedMode: VisualStyleMode;
  expectedObjects: string[];
  expectedAttributes: string[];
  spatialConstraints: string[];
  lightingExpectation: string;
  perspectiveExpectation: string;
}

export const VISUAL_CATEGORY_LABELS: Record<VisualCategory, string> = {
  objects_products: 'Objects & Products',
  animals_humans: 'Animals & Humans',
  vehicles_buildings: 'Vehicles & Buildings',
  nature_landscapes: 'Nature & Landscapes',
  science_technology: 'Science & Technology',
  multi_object: 'Multiple-Object Compositions',
  realistic_environments: 'Realistic Environments',
  artistic_cinematic: 'Artistic & Cinematic Scenes'
};

interface SeedSpec {
  subject: string;
  objects: string[];
  attrs: string[];
  spatial: string[];
}

const DOMAIN_SEEDS: Record<
  VisualCategory,
  {
    defaultMode: VisualStyleMode;
    templates: Array<{ prefix: string; lighting: string; perspective: string }>;
    subjects: SeedSpec[];
  }
> = {
  objects_products: {
    defaultMode: 'photorealistic',
    templates: [
      {
        prefix: 'Commercial studio product photograph of',
        lighting: 'soft diffused key light with crisp specular highlights and grounded contact shadow',
        perspective: 'eye-level macro three-quarter product angle'
      },
      {
        prefix: 'Minimalist luxury tabletop photograph featuring',
        lighting: 'warm directional side sunlight casting subtle natural shadows',
        perspective: '45-degree overhead shallow depth-of-field perspective'
      }
    ],
    subjects: [
      { subject: 'a brushed titanium mechanical wristwatch on dark travertine stone', objects: ['wristwatch', 'travertine stone'], attrs: ['brushed titanium', 'mechanical dial'], spatial: ['watch resting on stone'] },
      { subject: 'a handmade matte cobalt ceramic teapot beside two small matching cups', objects: ['teapot', 'cups'], attrs: ['matte cobalt ceramic'], spatial: ['teapot beside two cups'] },
      { subject: 'vintage brass binoculars with stitched brown leather grip on oak wood', objects: ['binoculars', 'oak surface'], attrs: ['brass', 'brown leather'], spatial: ['resting flat on wood'] },
      { subject: 'a transparent borosilicate espresso glass filled with layered crema coffee', objects: ['espresso glass', 'coffee'], attrs: ['transparent glass', 'crema foam'], spatial: ['centered on matte coaster'] },
      { subject: 'an anodized silver mirrorless camera with a 50mm prime glass lens', objects: ['camera', '50mm lens'], attrs: ['anodized silver', 'glass optic'], spatial: ['angled three-quarter view'] },
      { subject: 'a pair of open-back walnut wood audiophile headphones with black velour earpads', objects: ['headphones', 'walnut cups'], attrs: ['walnut wood', 'black velour'], spatial: ['standing upright'] },
      { subject: 'a hand-blown amber glass perfume flacon with a faceted crystal stopper', objects: ['perfume bottle', 'crystal stopper'], attrs: ['amber glass', 'faceted crystal'], spatial: ['centered on limestone plinth'] },
      { subject: 'a fountain pen with an engraved gold nib resting across cream cotton stationery', objects: ['fountain pen', 'paper'], attrs: ['gold nib', 'cream cotton'], spatial: ['pen diagonally atop paper'] },
      { subject: 'an aerodynamic white and navy running shoe with visible sculpted foam midsole', objects: ['running shoe'], attrs: ['white and navy mesh', 'sculpted foam'], spatial: ['side profile elevated slightly'] },
      { subject: 'a matte black pour-over gooseneck kettle next to a ribbed glass dripper', objects: ['gooseneck kettle', 'glass dripper'], attrs: ['matte black steel', 'ribbed glass'], spatial: ['kettle left of dripper'] },
      { subject: 'a carved olive-wood chess knight standing beside a brass timepiece', objects: ['chess knight', 'timepiece'], attrs: ['olive wood', 'brass'], spatial: ['foreground knight beside clock'] },
      { subject: 'a copper-bottomed French chef saucepan with stainless lid on dark slate', objects: ['saucepan', 'lid'], attrs: ['hammered copper', 'slate'], spatial: ['resting centered'] },
      { subject: 'a compact mechanical 65% keyboard with PBT cream and sage keycaps', objects: ['mechanical keyboard'], attrs: ['cream and sage keycaps'], spatial: ['isometric desk view'] },
      { subject: 'an emerald glass apothecary jar filled with dried lavender stems', objects: ['glass jar', 'lavender'], attrs: ['emerald glass', 'purple blooms'], spatial: ['stems inside jar'] },
      { subject: 'a sleek terracotta stoneware mortar and pestle with crushed green herbs', objects: ['mortar', 'pestle', 'herbs'], attrs: ['terracotta stoneware'], spatial: ['pestle inside mortar bowl'] },
      { subject: 'a frosted glass skincare serum dropper bottle with subtle water droplets', objects: ['dropper bottle', 'water droplets'], attrs: ['frosted glass', 'condensation'], spatial: ['upright with droplets on glass'] },
      { subject: 'an acoustically perforated walnut bluetooth speaker with brushed aluminum dial', objects: ['speaker', 'dial'], attrs: ['walnut slats', 'brushed aluminum'], spatial: ['centered straight-on view'] },
      { subject: 'a handmade leather field notebook bound with a brass clasp and pencil', objects: ['leather notebook', 'pencil'], attrs: ['cognac leather', 'brass clasp'], spatial: ['pencil parallel to spine'] },
      { subject: 'a prism-cut crystal decanter beside a lowball tumbler with clear ice sphere', objects: ['decanter', 'tumbler', 'ice sphere'], attrs: ['cut crystal'], spatial: ['tumbler foreground right of decanter'] },
      { subject: 'a matte sage cast-iron dutch oven pot on a butcher-block counter', objects: ['dutch oven'], attrs: ['matte sage enamel', 'cast iron'], spatial: ['resting on wood counter'] },
      { subject: 'a precision brass Vernier caliper displayed on dark engineering felt', objects: ['caliper', 'felt mat'], attrs: ['machined brass'], spatial: ['horizontal flat lay'] },
      { subject: 'an origami-folded charcoal felt desk organizer holding matte black pens', objects: ['desk organizer', 'pens'], attrs: ['charcoal felt'], spatial: ['pens upright inside organizer'] },
      { subject: 'a minimalist analog wall clock with thin black hands on off-white concrete', objects: ['wall clock'], attrs: ['minimalist dial', 'matte white'], spatial: ['mounted cleanly on wall'] },
      { subject: 'a pair of tortoiseshell acetate optical eyeglasses resting on linen fabric', objects: ['eyeglasses', 'linen'], attrs: ['tortoiseshell acetate'], spatial: ['partially folded on cloth'] },
      { subject: 'a stoneware matcha chawan bowl with a bamboo chasen whisk inside', objects: ['matcha bowl', 'bamboo whisk'], attrs: ['speckled stoneware', 'green tea powder'], spatial: ['whisk standing in bowl'] },
      { subject: 'a brushed steel insulated water flask beside a folded canvas daypack', objects: ['water flask', 'daypack'], attrs: ['brushed steel', 'olive canvas'], spatial: ['flask foreground left of pack'] },
      { subject: 'an illuminated warm filament Edison table lamp with smoked glass shade', objects: ['table lamp', 'filament bulb'], attrs: ['smoked glass', 'warm glow'], spatial: ['upright on dark pedestal'] },
      { subject: 'a handcrafted wooden violin scroll and bridge closeup with amber varnish', objects: ['violin'], attrs: ['glossy amber spruce'], spatial: ['diagonal close-up framing'] },
      { subject: 'a sleek titanium pocket compass open on a topographic paper map', objects: ['compass', 'map'], attrs: ['brushed titanium', 'printed contours'], spatial: ['open compass atop map'] },
      { subject: 'a minimalist porcelain flower vase holding three white calla lilies', objects: ['porcelain vase', 'calla lilies'], attrs: ['unglazed porcelain', 'white petals'], spatial: ['lilies rising from vase'] },
      { subject: 'a pair of black cast-iron bookends holding leather-bound encyclopedias', objects: ['bookends', 'books'], attrs: ['cast iron', 'embossed spines'], spatial: ['books clamped between ends'] },
      { subject: 'an anodized bronze espresso portafilter with fresh ground dark coffee', objects: ['portafilter', 'ground coffee'], attrs: ['bronze metal', 'walnut handle'], spatial: ['resting at slight diagonal'] },
      { subject: 'a faceted sapphire gemstone resting on dark velvet jeweler cloth', objects: ['sapphire gemstone', 'velvet cloth'], attrs: ['deep blue facets'], spatial: ['macro center composition'] },
      { subject: 'an ultralight carbon-fiber trekking pole with cork handle grip', objects: ['trekking pole'], attrs: ['woven carbon fiber', 'natural cork'], spatial: ['angled across frame'] },
      { subject: 'a glazed celadon ceramic platter holding fresh green figs and rosemary', objects: ['platter', 'figs', 'rosemary'], attrs: ['celadon glaze'], spatial: ['figs arranged atop platter'] }
    ]
  },
  animals_humans: {
    defaultMode: 'photorealistic',
    templates: [
      {
        prefix: 'National Geographic style candid documentary photograph of',
        lighting: 'natural golden-hour sunlight with realistic rim lighting and soft bokeh',
        perspective: 'eye-level 85mm telephoto compression'
      },
      {
        prefix: 'Lifelike editorial portrait photography showing',
        lighting: 'soft natural window light sculpting facial features and fur/skin microtexture',
        perspective: 'natural eye-level medium shot with accurate anatomy'
      }
    ],
    subjects: [
      { subject: 'a red fox standing alert in a misty pine forest clearing at dawn', objects: ['red fox', 'pine forest'], attrs: ['thick russet fur', 'alert ears'], spatial: ['fox centered in foreground clearing'] },
      { subject: 'an elderly Indian potter shaping a clay vessel on a spinning wheel', objects: ['potter', 'clay vessel', 'pottery wheel'], attrs: ['clay-dusted hands', 'cotton tunic'], spatial: ['artisan seated behind wheel'] },
      { subject: 'a snow leopard perched calmly on a rugged Himalayan rocky outcrop', objects: ['snow leopard', 'rocks'], attrs: ['spotted grey coat', 'long tail'], spatial: ['leopard perched high above valley'] },
      { subject: 'a female marine biologist inspecting coral samples on a research boat deck', objects: ['biologist', 'coral sample'], attrs: ['wetsuit', 'clipboards'], spatial: ['person mid-frame holding sample'] },
      { subject: 'a great grey owl gliding silently with wings fully spread over snowy meadow', objects: ['owl', 'snowy meadow'], attrs: ['barred feathers', 'spread wings'], spatial: ['mid-air above ground'] },
      { subject: 'a Japanese woodworker planing thin cedar shavings in a sunlit studio', objects: ['woodworker', 'hand plane', 'wood shavings'], attrs: ['apron', 'curly cedar ribbons'], spatial: ['leaning forward over workbench'] },
      { subject: 'two sea otters floating side by side in calm kelp-lined ocean water', objects: ['sea otters', 'kelp'], attrs: ['wet brown fur', 'calm ripples'], spatial: ['two otters floating beside each other'] },
      { subject: 'a concert cellist playing intently on a dimly lit wooden stage', objects: ['cellist', 'cello', 'bow'], attrs: ['evening attire', 'amber wood'], spatial: ['musician seated holding cello'] },
      { subject: 'a Bengal tiger walking gracefully along a shallow sunlit forest stream', objects: ['Bengal tiger', 'stream'], attrs: ['orange and black stripes', 'water reflections'], spatial: ['tiger striding through shallow water'] },
      { subject: 'a young mountain climber resting with chalked hands beneath a granite cliff', objects: ['climber', 'granite cliff'], attrs: ['helmet', 'climbing harness'], spatial: ['climber seated against rock wall'] },
      { subject: 'a flock of pink flamingos wading together in a mirror-calm shallow salt lagoon', objects: ['flamingos', 'lagoon'], attrs: ['pale pink plumage', 'long legs'], spatial: ['grouped birds mirrored in water'] },
      { subject: 'a female astrophysicist writing equations beside an observatory dome', objects: ['astrophysicist', 'observatory dome'], attrs: ['glasses', 'notebook'], spatial: ['foreground person before dome'] },
      { subject: 'an African elephant calf walking beside its mother across dusty savanna grass', objects: ['elephant mother', 'elephant calf', 'savanna'], attrs: ['wrinkled grey skin'], spatial: ['calf closely flanking mother'] },
      { subject: 'a classical violinist tuning strings by warm afternoon window light', objects: ['violinist', 'violin'], attrs: ['concentrated gaze', 'arched bow'], spatial: ['profile beside tall window'] },
      { subject: 'a green sea turtle swimming gracefully above sun-dappled turquoise coral', objects: ['sea turtle', 'coral reef'], attrs: ['patterned carapace', 'light caustics'], spatial: ['turtle angling diagonally upward'] },
      { subject: 'an alpine hiker in a windproof jacket pausing on a rocky ridge above clouds', objects: ['hiker', 'backpack', 'cloud sea'], attrs: ['red shell jacket'], spatial: ['person foreground overlooking valley'] },
      { subject: 'a Border Collie dog leaping mid-air to catch a yellow flying disc on lawn', objects: ['Border Collie', 'disc'], attrs: ['black-white coat', 'dynamic motion'], spatial: ['dog suspended mid-air chasing disc'] },
      { subject: 'an elderly watchmaker using a brass loupe to inspect tiny clock gears', objects: ['watchmaker', 'loupe', 'gears'], attrs: ['magnifying eyepiece', 'tweezers'], spatial: ['leaning over detailed bench'] },
      { subject: 'a humpback whale breaching dramatically against subarctic twilight waters', objects: ['humpback whale', 'ocean splash'], attrs: ['barnacle-textured fins', 'spray plume'], spatial: ['whale rising steeply from sea'] },
      { subject: 'a marathon runner crossing a shaded tree-lined avenue in morning mist', objects: ['runner', 'trees'], attrs: ['athletic stride', 'morning breath mist'], spatial: ['centered down tree-lined perspective'] },
      { subject: 'a vibrant kingfisher bird perched on a mossy twig with a tiny silver fish', objects: ['kingfisher', 'twig', 'fish'], attrs: ['iridescent blue-orange feathers'], spatial: ['bird gripping horizontal branch'] },
      { subject: 'a baker dusting flour over rustic sourdough loaves on a timber counter', objects: ['baker', 'sourdough loaves'], attrs: ['linen apron', 'floating flour cloud'], spatial: ['hands above three loaves'] },
      { subject: 'a grizzly bear catching leaping salmon at the crest of a white-water waterfall', objects: ['grizzly bear', 'salmon', 'waterfall'], attrs: ['wet brown coat', 'spray droplets'], spatial: ['bear atop rock ledge'] },
      { subject: 'two synchronized rowers sculling across a glassy dawn river', objects: ['rowers', 'racing shell', 'oars'], attrs: ['matching strokes', 'V-shaped wake'], spatial: ['boat slicing across calm water'] },
      { subject: 'a snowshoe hare camouflaged against wind-packed alpine snow', objects: ['snowshoe hare', 'snow'], attrs: ['pure white winter coat', 'black ear tips'], spatial: ['crouched left of wind drift'] },
      { subject: 'a botanist sketching wild orchids inside a glasshouse conservatory', objects: ['botanist', 'sketchbook', 'orchids'], attrs: ['linen shirt', 'colored pencils'], spatial: ['seated among potted flora'] },
      { subject: 'an emperor penguin chick nestled beside an adult on Antarctic ice', objects: ['adult penguin', 'penguin chick'], attrs: ['downy grey chick', 'golden collar'], spatial: ['chick standing between adult feet'] },
      { subject: 'a firefighter inspecting equipment beside a red fire engine after rain', objects: ['firefighter', 'fire engine'], attrs: ['reflective yellow trim', 'wet asphalt'], spatial: ['person standing next to truck door'] },
      { subject: 'a peregrine falcon folded into a high-speed dive against pale overcast sky', objects: ['peregrine falcon'], attrs: ['slate-blue wings', 'swept silhouette'], spatial: ['diagonal downward trajectory'] },
      { subject: 'an architect reviewing rolled blueprints with calipers on a drafting table', objects: ['architect', 'blueprints'], attrs: ['rolled paper sheets', 'focused expression'], spatial: ['hands spread over plans'] },
      { subject: 'a koala sleeping wedged comfortably in the fork of a eucalyptus tree', objects: ['koala', 'eucalyptus branch'], attrs: ['fluffy grey ears', 'peeling bark'], spatial: ['curled between twin branches'] },
      { subject: 'a glassblower shaping molten glowing glass at the end of a blowpipe', objects: ['glassblower', 'molten glass', 'blowpipe'], attrs: ['orange incandescent glow'], spatial: ['furnace behind artisan'] },
      { subject: 'a cheetah sprinting across dry savanna dust at full extension', objects: ['cheetah', 'savanna dust'], attrs: ['spotted coat', 'tear marks'], spatial: ['horizontal motion blur background'] },
      { subject: 'a violinist and cellist rehearsing a duet inside an empty historic hall', objects: ['violinist', 'cellist', 'concert hall'], attrs: ['arched timber hall'], spatial: ['two musicians centered on stage'] },
      { subject: 'a monarch butterfly resting delicately on bright orange milkweed blossoms', objects: ['monarch butterfly', 'milkweed flowers'], attrs: ['stained-glass wing veins'], spatial: ['macro profile on flower cluster'] }
    ]
  },
  vehicles_buildings: {
    defaultMode: 'photorealistic',
    templates: [
      {
        prefix: 'Architectural and industrial photography capturing',
        lighting: 'crisp late-afternoon sunlight defining sharp geometric lines and realistic reflections',
        perspective: 'wide tilt-shift architectural framing with true vertical lines'
      },
      {
        prefix: 'High-detail exterior vehicle and structural design shot of',
        lighting: 'overcast softbox sky reflection across metallic and glass surfaces',
        perspective: 'dynamic three-quarter low-horizon perspective'
      }
    ],
    subjects: [
      { subject: 'a sleek silver electric touring sedan parked before a travertine modernist pavilion', objects: ['electric sedan', 'modernist pavilion'], attrs: ['silver metallic paint', 'frameless glass'], spatial: ['car parked foreground right of pavilion'] },
      { subject: 'the carved red sandstone arches of an ancient Indian stepwell chand baori', objects: ['stepwell', 'sandstone arches'], attrs: ['geometric descending stairs', 'terracotta sandstone'], spatial: ['symmetrical deep geometric descent'] },
      { subject: 'a high-speed aerodynamic bullet train gliding past Mount Fuji on a clear morning', objects: ['bullet train', 'rail viaduct', 'Mount Fuji'], attrs: ['white and blue nose cone'], spatial: ['train foreground crossing bridge before mountain'] },
      { subject: 'a brutalist concrete art museum cantilevered over a calm reflecting pool', objects: ['concrete museum', 'reflecting pool'], attrs: ['board-formed concrete', 'mirror reflection'], spatial: ['building suspended over water'] },
      { subject: 'a twin-turboprop bush seaplane docked beside a timber pier in Alaska', objects: ['seaplane', 'pontoons', 'wooden pier'], attrs: ['yellow fuselage', 'twin propellers'], spatial: ['floating moored beside dock'] },
      { subject: 'an ornate Dravidian temple gopuram tower richly sculpted against a deep blue sky', objects: ['temple gopuram', 'carved tiers'], attrs: ['colorful stone sculptures', 'stepped pyramid'], spatial: ['upward vertical architectural view'] },
      { subject: 'a red-brick Victorian railway viaduct carrying a commuter train across a green gorge', objects: ['stone viaduct', 'train', 'valley'], attrs: ['tall masonry arches'], spatial: ['spanning horizontally valley-to-valley'] },
      { subject: 'an autonomous electric delivery pod turning cleanly onto a cobblestone plaza', objects: ['delivery vehicle', 'cobblestones'], attrs: ['matte white shell', 'lidar dome'], spatial: ['three-quarter street level view'] },
      { subject: 'a geodesic glass botanical conservatory glowing warmly at dusk', objects: ['glass conservatory', 'steel lattice'], attrs: ['illuminated interior flora'], spatial: ['dome centered in twilight garden'] },
      { subject: 'a classic restored silver 1960s grand touring coupe parked along the Amalfi coast', objects: ['vintage coupe', 'coastal cliff'], attrs: ['chrome bumpers', 'spoke wheels'], spatial: ['parked beside low stone parapet'] },
      { subject: 'a contemporary Scandinavian timber library featuring sweeping curved oak balconies', objects: ['timber library', 'oak balconies', 'skylights'], attrs: ['warm blond wood', 'glass atrium'], spatial: ['interior wide view showing balconies'] },
      { subject: 'a suspension bridge rising through morning marine fog across a wide strait', objects: ['suspension bridge', 'steel cables', 'towers'], attrs: ['orange-red towers', 'low mist'], spatial: ['diagonal sweep vanishing into fog'] },
      { subject: 'a heavy-lift coaxial cargo helicopter hovering above an offshore supply vessel', objects: ['cargo helicopter', 'supply ship'], attrs: ['twin rotor blades', 'maritime markings'], spatial: ['hovering centered above helipad'] },
      { subject: 'the Mughal sandstone and white marble facade of Humayun Tomb framed by water channels', objects: ['sandstone mausoleum', 'marble dome', 'charbagh pool'], attrs: ['symmetrical arches', 'double dome'], spatial: ['central axis aligned down pool'] },
      { subject: 'a solar-paneled curved transit tram gliding through a leafy European boulevard', objects: ['electric tram', 'boulevard trees'], attrs: ['sleek silver-green livery'], spatial: ['angled approaching along tracks'] },
      { subject: 'a minimalist Japanese cedar residence wrapped around a quiet gravel zen courtyard', objects: ['cedar house', 'gravel garden'], attrs: ['charred shou sugi ban wood', 'shoji screens'], spatial: ['horizontal pavilion framing garden'] },
      { subject: 'a vintage radial-engine biplane banking over golden wheat patchwork fields', objects: ['biplane', 'propeller', 'fields'], attrs: ['canvas wings', 'bracing struts'], spatial: ['air-to-air banking angle'] },
      { subject: 'a spiral concrete and steel observation tower overlooking Danish pine woodland', objects: ['spiral tower', 'forest canopy'], attrs: ['helical walkway ramp'], spatial: ['tower rising seamlessly from trees'] },
      { subject: 'a sleek electric hydrofoil ferry skimming above calm dark fjord water', objects: ['hydrofoil ferry', 'fjord'], attrs: ['elevated hull above water', 'white wake'], spatial: ['crossing midground left to right'] },
      { subject: 'a Gothic cathedral vaulted stone ceiling lit by stained-glass morning rays', objects: ['vaulted ceiling', 'ribbed arches', 'stained glass'], attrs: ['limestone ribs', 'colored sunbeams'], spatial: ['upward symmetrical perspective'] },
      { subject: 'an expedition 4x4 overland camper parked beside red desert sandstone monoliths', objects: ['overland camper', 'sandstone buttes'], attrs: ['roof rack', 'mud-terrain tires'], spatial: ['parked foreground left before cliffs'] },
      { subject: 'an ultra-modern diagrid glass skyscraper reflecting cirrus clouds', objects: ['glass skyscraper', 'steel diagrid'], attrs: ['crystalline triangular panels'], spatial: ['dramatic upward three-point perspective'] },
      { subject: 'a three-masted tall sailing ship anchored in a calm stone harbor at sunrise', objects: ['tall ship', 'masts', 'stone jetty'], attrs: ['wooden hull', 'rigging'], spatial: ['profile reflected in harbor water'] },
      { subject: 'an octagonal Renaissance stone baptistery surrounded by cobbled Italian piazza', objects: ['stone baptistery', 'piazza'], attrs: ['green and white marble inlay'], spatial: ['square three-quarter architectural view'] },
      { subject: 'an electric hypercar wind-tunnel aerodynamic test silhouette with smoke streamlines', objects: ['sports car', 'smoke streamlines'], attrs: ['smooth airflow ribbons', 'carbon aero'], spatial: ['clean side profile inside tunnel'] },
      { subject: 'a historic cliffside lighthouse overlooking crashing Atlantic waves at twilight', objects: ['lighthouse', 'ocean waves', 'cliff'], attrs: ['whitewashed tower', 'warm beacon'], spatial: ['tower anchored on right headland'] },
      { subject: 'a floating timber houseboat moored among autumn birch trees on a calm lake', objects: ['houseboat', 'birch trees', 'lake'], attrs: ['natural larch siding', 'warm windows'], spatial: ['resting cleanly on calm water'] },
      { subject: 'the geometric lattice domes of an Islamic heritage courtyard with turquoise tiles', objects: ['courtyard arches', 'turquoise tilework'], attrs: ['intricate muqarnas', 'cobalt patterns'], spatial: ['centered arcade view'] },
      { subject: 'a streamlined electric cargo locomotive hauling intermodal containers across a pass', objects: ['locomotive', 'freight cars', 'mountain pass'], attrs: ['clean pantograph', 'curved track'], spatial: ['S-curve descending valley'] },
      { subject: 'a cantilevered clifftop glass villa illuminated softly against dusk Pacific horizon', objects: ['glass villa', 'cliffside', 'ocean'], attrs: ['warm interior glow', 'infinity pool'], spatial: ['exterior three-quarter dusk shot'] },
      { subject: 'a delta-wing supersonic demonstrator aircraft resting inside a clean white hangar', objects: ['delta aircraft', 'hangar'], attrs: ['matte composite skin', 'polished hangar floor'], spatial: ['nose angled toward camera'] },
      { subject: 'an ancient Roman stone aqueduct spanning a quiet cypress valley', objects: ['stone aqueduct', 'arches', 'cypress trees'], attrs: ['weathered travertine blocks'], spatial: ['running diagonally into distance'] },
      { subject: 'a compact electric microcar charging beside a wood-clad smart curb canopy', objects: ['microcar', 'charging canopy'], attrs: ['mint-green compact body', 'charging cable'], spatial: ['plugged in beside sidewalk'] },
      { subject: 'an inverted curved copper-clad concert hall glistening beside calm harbor water', objects: ['concert hall', 'copper cladding'], attrs: ['sculptural wave roof'], spatial: ['waterfront reflection shot'] },
      { subject: 'a restored steam tram climbing a steep cobbled street in Lisbon', objects: ['yellow tram', 'cobblestones'], attrs: ['classic brass headlight', 'overhead wire'], spatial: ['climbing diagonally up narrow lane'] }
    ]
  },
  nature_landscapes: {
    defaultMode: 'photorealistic',
    templates: [
      {
        prefix: 'Large-format landscape photograph capturing',
        lighting: 'golden-hour atmospheric raking light with deep volumetric mist and realistic shadows',
        perspective: 'wide 24mm landscape framing with clear foreground anchor and deep horizon'
      },
      {
        prefix: 'Pristine wilderness nature photograph of',
        lighting: 'clear crisp alpine daylight with authentic natural color grading',
        perspective: 'balanced panoramic landscape perspective'
      }
    ],
    subjects: [
      { subject: 'a mirror-still glacial lake reflecting jagged snow-dusted Dolomite peaks at sunrise', objects: ['glacial lake', 'mountain peaks', 'shoreline rocks'], attrs: ['turquoise water', 'sharp reflection'], spatial: ['boulders foreground, peaks horizon'] },
      { subject: 'wind-sculpted apricot sand dunes casting razor-sharp shadows across the Namib desert', objects: ['sand dunes', 'shadow ridges'], attrs: ['rippled wind texture', 'S-curve crests'], spatial: ['diagonal ridges sweeping backward'] },
      { subject: 'tiered emerald moss waterfalls cascading through a misty basalt canyon in Iceland', objects: ['waterfalls', 'basalt cliffs', 'moss'], attrs: ['black volcanic stone', 'silky cascades'], spatial: ['multi-level drops filling frame'] },
      { subject: 'ancient redwood trees towering into thick coastal morning fog beams', objects: ['redwood trunks', 'ferns', 'light rays'], attrs: ['furrowed bark', 'crepuscular rays'], spatial: ['vertical trunks rising into canopy mist'] },
      { subject: 'bioluminescent turquoise waves breaking along a quiet moonlit tropical cove', objects: ['ocean waves', 'wet sand', 'silhouetted palms'], attrs: ['glowing blue surf edge'], spatial: ['curved shoreline leading left'] },
      { subject: 'terraced emerald rice paddies catching dawn clouds in Yunnan valley', objects: ['rice terraces', 'water mirrors'], attrs: ['contoured flooded steps'], spatial: ['stepped layers ascending hillside'] },
      { subject: 'dramatic hexagonal basalt sea stacks pounded by North Atlantic swells', objects: ['basalt columns', 'ocean swell'], attrs: ['geometrical stone joints', 'sea spray'], spatial: ['stacks rising foreground right'] },
      { subject: 'a fiery maple woodland reflected in a slow winding autumn stream', objects: ['maple trees', 'stream', 'fallen leaves'], attrs: ['crimson foliage', 'clear brown-amber water'], spatial: ['stream winding down center'] },
      { subject: 'green aurora borealis ribbons arching cleanly over snow-covered Arctic fjord peaks', objects: ['aurora ribbons', 'fjord', 'snow peaks'], attrs: ['starry night sky', 'water reflection'], spatial: ['arc spanning upper sky'] },
      { subject: 'limestone karst pillars emerging above morning river mist in Guilin', objects: ['karst peaks', 'river', 'mist'], attrs: ['steep vegetated pinnacles'], spatial: ['layered atmospheric depth planes'] },
      { subject: 'golden aspen groves carpeting rolling Colorado foothills beneath crisp blue sky', objects: ['aspen grove', 'white trunks', 'foothills'], attrs: ['bright yellow canopy'], spatial: ['sweeping hillside slope'] },
      { subject: 'an active volcanic caldera with glowing lava cracks beneath dark twilight clouds', objects: ['caldera', 'lava fissures', 'smoke'], attrs: ['crusted black basalt', 'incandescent orange seams'], spatial: ['foreground rim overlooking crater'] },
      { subject: 'blooming wild lavender rows stretching toward a solitary stone farmhouse in Provence', objects: ['lavender rows', 'stone farmhouse'], attrs: ['violet furrows', 'distant hills'], spatial: ['converging purple rows'] },
      { subject: 'sculpted turquoise glacier ice cave interior lit by filtered surface daylight', objects: ['ice cave', 'ice arches'], attrs: ['scalloped translucent blue ice'], spatial: ['tunnel opening framing light'] },
      { subject: 'a winding river oxbow cutting across golden-green Alaskan tundra at late afternoon', objects: ['river oxbow', 'tundra'], attrs: ['meandering loops', 'autumn scrub'], spatial: ['elevated overlook perspective'] },
      { subject: 'white chalk cliffs plunging vertically into emerald English Channel waters', objects: ['chalk cliffs', 'grassy headland', 'sea'], attrs: ['layered white strata'], spatial: ['cliff curve sweeping forward'] },
      { subject: 'giant saguaro cacti standing silhouetted against a warm Sonoran sunset sky', objects: ['saguaro cacti', 'desert scrub'], attrs: ['ribbed arms', 'warm desert dusk'], spatial: ['three tall cacti off-center'] },
      { subject: 'crystal clear cenote sinkhole illuminated from above by hanging vine roots', objects: ['cenote pool', 'hanging roots', 'limestone rim'], attrs: ['sunlight shaft piercing water'], spatial: ['looking across underground cavern'] },
      { subject: 'windblown coastal sea grass dunes leading out toward stormy silver surf', objects: ['marram grass', 'sand trail', 'ocean surf'], attrs: ['muted cool greys and greens'], spatial: ['trail guiding eye to ocean'] },
      { subject: 'high-altitude Atacama salt flats forming polygonal crust tiles before distant volcanoes', objects: ['salt crust polygons', 'Andes volcanoes'], attrs: ['white mineral ridges'], spatial: ['cracked floor foreground to horizon'] },
      { subject: 'misty temperate rainforest filled with moss-draped Sitka spruce branches', objects: ['spruce trees', 'hanging moss', 'fern floor'], attrs: ['damp emerald saturation'], spatial: ['dense depth through foggy woodland'] },
      { subject: 'a solitary windswept cypress tree anchored on granite coastal rock above pacific mist', objects: ['cypress tree', 'granite rock', 'surf'], attrs: ['gnarled sculpted trunk'], spatial: ['tree perched left of surf'] },
      { subject: 'cherry blossom trees arching cleanly over a quiet stone canal in Kyoto', objects: ['cherry trees', 'stone canal', 'petals'], attrs: ['pale pink blossoms', 'floating petals'], spatial: ['trees arching both sides over water'] },
      { subject: 'steep red rock slot canyon illuminated by a narrow midday sunbeam bouncing off sandstone', objects: ['slot canyon walls', 'sandstone striations'], attrs: ['warm amber reflected light'], spatial: ['narrow vertical sinuous gap'] },
      { subject: 'subalpine wildflower meadow bursting with lupines and Indian paintbrush below snow peaks', objects: ['wildflowers', 'mountain peaks'], attrs: ['violet and scarlet blooms'], spatial: ['dense flowers foreground to ridge'] },
      { subject: 'a frozen Baikal lake surface patterned with deep emerald methane bubbles and ice fractures', objects: ['frozen lake', 'ice bubbles', 'fracture lines'], attrs: ['glass-clear dark ice'], spatial: ['wide low-angle foreground focus'] },
      { subject: 'massive cumulus storm tower lit golden at sunset over flat Kansas prairie', objects: ['supercell cloud', 'prairie grass'], attrs: ['sculpted anvil cloud'], spatial: ['low horizon 80% sky'] },
      { subject: 'emerald mangrove roots arching cleanly into crystal shallow Caribbean lagoon', objects: ['mangrove roots', 'lagoon water'], attrs: ['refracted dappled bottom sand'], spatial: ['half-submerged root labyrinth'] },
      { subject: 'dramatic travertine thermal terraces cascading pale limestone pools in Pamukkale', objects: ['travertine pools', 'limestone steps'], attrs: ['chalk-white mineral rims', 'pale blue water'], spatial: ['terraced pools stepping downward'] },
      { subject: 'a meandering gravel-braided glacial river valley framed by steep New Zealand peaks', objects: ['braided river', 'gravel bars', 'peaks'], attrs: ['milky glacial flour turquoise'], spatial: ['wide valley view'] },
      { subject: 'silent mist rising off a dark pine tarn as dawn touches distant granite spires', objects: ['mountain tarn', 'pine silhouette', 'granite spires'], attrs: ['purple-gold dawn'], spatial: ['centered tranquil lake'] },
      { subject: 'ancient twisted bristlecone pine anchored among pale dolomite scree under stars', objects: ['bristlecone pine', 'dolomite scree', 'night sky'], attrs: ['amber weathered wood'], spatial: ['tree right foreground'] },
      { subject: 'cascading terraced limestone waterfalls surrounded by lush turquoise forest in Croatia', objects: ['lakes', 'waterfalls', 'deciduous forest'], attrs: ['clear stepped pools'], spatial: ['wooden boardwalk corner to waterfalls'] },
      { subject: 'crimson desert mesas rising from red clay plain under wide late-day clouds', objects: ['sandstone mesas', 'desert scrub'], attrs: ['iron-rich red rock'], spatial: ['flat plain leading to monumental buttes'] },
      { subject: 'a narrow fjord winding past vertical granite waterfalls in western Norway', objects: ['fjord water', 'granite walls', 'waterfalls'], attrs: ['deep dark green sea'], spatial: ['symmetric steep fjord corridor'] }
    ]
  },
  science_technology: {
    defaultMode: 'photorealistic',
    templates: [
      {
        prefix: 'High-precision scientific and engineering photograph of',
        lighting: 'crisp laboratory illumination highlighting metallic machining, optics, and clean surfaces',
        perspective: 'accurate technical three-quarter perspective with realistic depth'
      },
      {
        prefix: 'Detailed technical visualization showing',
        lighting: 'clean studio and subtle instrumental rim lighting with physically plausible materials',
        perspective: 'sharp orthographic-inspired or macro cutaway view'
      }
    ],
    subjects: [
      { subject: 'a gold-plated dilution refrigerator chandelier inside a superconducting quantum computer lab', objects: ['quantum dilution refrigerator', 'coaxial cables', 'gold plates'], attrs: ['stacked copper-gold stages', 'braided microwave coax'], spatial: ['suspended vertical cylinder centered'] },
      { subject: 'a robotic six-axis surgical arm calibrated over a clean sterile stainless operating table', objects: ['robotic arm', 'operating table', 'optical sensors'], attrs: ['white composite shell', 'articulated joints'], spatial: ['arm poised cleanly above table'] },
      { subject: 'a silicon semiconductor wafer reflecting iridescent rainbow diffraction inside an ISO cleanroom', objects: ['silicon wafer', 'robotic handler', 'cleanroom'], attrs: ['mirror-smooth wafer grid', 'amber cleanroom glow'], spatial: ['wafer held horizontally foreground'] },
      { subject: 'an optical laser interferometry breadboard with precision mirrors, lenses, and faint red beam', objects: ['optical table', 'mirrors', 'beam splitters'], attrs: ['tapped stainless breadboard', 'machined mounts'], spatial: ['top-down diagonal grid layout'] },
      { subject: 'a Mars exploration rover rolling across dusty iron-oxide rocky terrain under pale butterscotch sky', objects: ['Mars rover', 'mast camera', 'six wheels'], attrs: ['titanium rocker-bogie wheels', 'dusty solar deck'], spatial: ['rover left midground with wheel tracks'] },
      { subject: 'a cutaway mechanical aerospace turbofan jet engine revealing compressor blades and combustion chamber', objects: ['turbofan engine', 'titanium blades', 'shaft'], attrs: ['precision machined metal', 'cutaway casing'], spatial: ['three-quarter open cross-section'] },
      { subject: 'a segmented hexagonal gold-coated space telescope mirror array inside a clean assembly hall', objects: ['hexagonal mirror', 'cleanroom cranes'], attrs: ['beryllium gold segments'], spatial: ['giant primary mirror standing upright'] },
      { subject: 'an electron microscope laboratory bench with specimen vacuum chamber and monitor waveforms', objects: ['electron microscope', 'vacuum column', 'displays'], attrs: ['cylindrical stainless column'], spatial: ['instrument centered on vibration bench'] },
      { subject: 'a bright sunlit indoor vertical hydroponic farm racking leafy greens under full-spectrum LEDs', objects: ['hydroponic racks', 'lettuce plants', 'LED bars'], attrs: ['stacked white channels', 'lush greens'], spatial: ['receding aisle between tall racks'] },
      { subject: 'a toroidal tokamak fusion reactor interior lined with tiled tungsten first-wall armor', objects: ['tokamak chamber', 'tungsten tiles'], attrs: ['curved metallic D-shaped ring'], spatial: ['interior curved corridor view'] },
      { subject: 'a precision CRISPR micropipette transferring clear reagent into a 96-well PCR microplate', objects: ['micropipette', '96-well plate'], attrs: ['clear polymer tips', 'blue accents'], spatial: ['macro angled down toward plate'] },
      { subject: 'an autonomous quadruped inspection robot climbing textured steel industrial stairs', objects: ['quadruped robot', 'steel stairs'], attrs: ['yellow matte body', 'lidar head'], spatial: ['robot ascending diagonally'] },
      { subject: 'a sleek deep-ocean research submersible suspended beside a titanium manipulator arm underwater', objects: ['research submersible', 'robotic claw', 'floodlights'], attrs: ['syntactic foam yellow', 'acrylic sphere'], spatial: ['hovering above basalt seabed'] },
      { subject: 'an orbital CubeSat 6U satellite chassis with deployed solar arrays tested on an optical stand', objects: ['CubeSat', 'solar wings', 'lens'], attrs: ['anodized aluminum frame', 'gallium arsenide cells'], spatial: ['angled in test rig'] },
      { subject: 'a microscopic cross-section visualization of green plant cells showing cell walls and chloroplasts', objects: ['plant cells', 'cell walls', 'chloroplasts'], attrs: ['emerald oval organelles', 'translucent membranes'], spatial: ['tessellated cellular mosaic'] },
      { subject: 'a wind-turbine nacelle generator assembly showing copper stator windings and planetary gearbox', objects: ['copper stator', 'gearbox', 'turbine housing'], attrs: ['heavy steel teeth', 'varnished copper coils'], spatial: ['clean open industrial cutaway'] },
      { subject: 'a high-voltage solid-state battery research pouch cell under mechanical test press', objects: ['pouch cell', 'copper tabs', 'test leads'], attrs: ['silver foil pouch', 'precision clips'], spatial: ['centered on insulated platen'] },
      { subject: 'a parabolic radio telescope array spanning a high-altitude New Mexico desert plain at dusk', objects: ['radio dishes', 'rail tracks', 'desert'], attrs: ['white lattice parabolas'], spatial: ['row of dishes converging into distance'] },
      { subject: 'a photonic crystal optical fiber cable bundle glowing cleanly along polished cleaved ends', objects: ['optical fibers', 'glass ends'], attrs: ['clean cool white-blue light pipes'], spatial: ['macro angled bundle'] },
      { subject: 'a stainless-steel bioreactor fermenter tank array connected by sanitary orbital-welded piping', objects: ['bioreactor tanks', 'stainless piping', 'gauges'], attrs: ['mirror-polished steel'], spatial: ['row of three vessels'] },
      { subject: 'a graphene honeycomb atomic lattice 3D scientific structural render with crisp specular bonds', objects: ['carbon atoms', 'hexagonal bonds'], attrs: ['metallic grey spheres', 'silver struts'], spatial: ['angled atomic sheet'] },
      { subject: 'an anemometer and pyranometer solar weather monitoring mast overlooking photovoltaic solar rows', objects: ['weather mast', 'solar panels'], attrs: ['spun aluminum cups', 'blue monocrystalline array'], spatial: ['mast foreground, array midground'] },
      { subject: 'a CNC five-axis milling spindle carving a complex aerospace aluminum bulkhead', objects: ['CNC spindle', 'metal bulkhead', 'chips'], attrs: ['coolant mist', 'machined pockets'], spatial: ['closeup angled inside enclosure'] },
      { subject: 'a superconducting maglev levitation coil track prototype inside a university physics bay', objects: ['maglev track', 'cryostat pod'], attrs: ['liquid nitrogen vapor', 'copper coils'], spatial: ['elevated pod hovering cleanly above rail'] },
      { subject: 'a centrifuge rotor loaded evenly with labeled microcentrifuge sample tubes in a clinical lab', objects: ['centrifuge', 'sample tubes'], attrs: ['brushed aluminum rotor', 'color caps'], spatial: ['open lid top-angle view'] },
      { subject: 'a wearable neural EEG headset with gold dry electrodes on an understated display bust', objects: ['EEG headset', 'electrodes'], attrs: ['matte charcoal shell', 'gold pins'], spatial: ['clean three-quarter studio view'] },
      { subject: 'a modular solid-oxide fuel cell stack showing ceramic electrolyte plates and steel interconnects', objects: ['fuel cell stack', 'ceramic plates'], attrs: ['layered precision stack'], spatial: ['clean exploded technical assembly'] },
      { subject: 'an underwater acoustic glider drone deployed cleanly in sunlit open ocean water', objects: ['ocean glider', 'wings', 'antenna'], attrs: ['yellow torpedo fuselage'], spatial: ['gliding angled below surface'] },
      { subject: 'a DNA double helix structural model built cleanly with color-coded molecular base pairs', objects: ['DNA helix', 'molecular bonds'], attrs: ['clean scientific plastics', 'depth shadow'], spatial: ['vertical spiral centerpiece'] },
      { subject: 'an aerospace composite autoclave curing chamber open to reveal a carbon-fiber wing spar', objects: ['autoclave', 'wing spar'], attrs: ['woven black carbon', 'steel ring door'], spatial: ['looking straight into chamber'] },
      { subject: 'a high-resolution Doppler radar weather dome mounted atop a snowy mountain observatory', objects: ['radar radome', 'observatory'], attrs: ['white geodesic sphere'], spatial: ['perched atop rocky summit'] },
      { subject: 'a precision mass spectrometer ion trap manifold under clean optical lighting', objects: ['ion trap', 'steel vacuum flanges'], attrs: ['machined ConFlat bolts', 'copper gaskets'], spatial: ['macro angled inspection view'] },
      { subject: 'a geothermal steam turbine hall with insulated silver pipes and monitoring control console', objects: ['steam turbine', 'pipes', 'console'], attrs: ['clean industrial lighting'], spatial: ['wide walkway depth'] },
      { subject: 'a humanoid dexterous robotic hand holding a raw egg gently without cracking its shell', objects: ['robotic hand', 'white egg'], attrs: ['articulated metal tendons', 'tactile fingertips'], spatial: ['closeup centered grasp'] },
      { subject: 'an atmospheric LiDAR telescope firing a faint green calibration beam into clear starry sky', objects: ['telescope dome', 'green laser beam', 'stars'], attrs: ['collimated beam', 'mountain peak'], spatial: ['dome bottom right, beam angling upper left'] }
    ]
  },
  multi_object: {
    defaultMode: 'photorealistic',
    templates: [
      {
        prefix: 'Precisely composed multi-object tabletop photograph showing',
        lighting: 'consistent natural key lighting with unified shadow directions across all objects',
        perspective: 'clear three-quarter perspective preserving distinct boundaries between every item'
      },
      {
        prefix: 'Crisp studio still life arrangement clearly featuring',
        lighting: 'balanced directional lighting highlighting contrasting textures and spatial depth',
        perspective: 'natural eye-level framing with accurate relative object scale'
      }
    ],
    subjects: [
      { subject: 'a red ceramic mug on the left, an open hardcover book in the center, and a small brass desk lamp on the right', objects: ['red mug', 'open book', 'brass lamp'], attrs: ['ceramic red', 'cream pages', 'brass metal'], spatial: ['mug left', 'book center', 'lamp right'] },
      { subject: 'a green glass apple resting atop three stacked leather notebooks beside a silver fountain pen', objects: ['glass apple', 'three notebooks', 'fountain pen'], attrs: ['green glass', 'stacked leather'], spatial: ['apple on top of stack', 'pen beside'] },
      { subject: 'a wooden violin leaning against an armchair with a metronome and sheet music on a nearby stand', objects: ['violin', 'armchair', 'metronome', 'music stand'], attrs: ['amber wood', 'printed score'], spatial: ['violin against chair', 'stand foreground'] },
      { subject: 'four chess pieces—a white queen, black knight, white rook, and black bishop—arranged on a walnut board beside an hourglass', objects: ['white queen', 'black knight', 'white rook', 'black bishop', 'hourglass'], attrs: ['polished wood', 'sand timer'], spatial: ['pieces spaced on squares', 'hourglass off-board right'] },
      { subject: 'a blue ceramic watering can pouring water droplets near three terracotta pots holding basil, rosemary, and mint', objects: ['watering can', 'three terracotta pots', 'herbs'], attrs: ['blue glaze', 'terracotta', 'green leaves'], spatial: ['watering can tilted above three lined pots'] },
      { subject: 'a vintage film camera, three brass lenses, a light meter, and a rolled leather strap on a slate table', objects: ['film camera', 'three lenses', 'light meter', 'leather strap'], attrs: ['black and chrome metal'], spatial: ['neatly spaced grid flat-lay'] },
      { subject: 'a yellow submarine toy beside a blue toy sailboat and a red rubber ball on white sand', objects: ['toy submarine', 'toy sailboat', 'red ball'], attrs: ['yellow', 'blue', 'red'], spatial: ['three distinct toys spaced horizontally'] },
      { subject: 'an earthenware pitcher, a loaf of crusty bread on a cutting board, two green pears, and a folded linen napkin', objects: ['pitcher', 'bread loaf', 'two pears', 'napkin'], attrs: ['rustic ceramic', 'golden crust'], spatial: ['diagonal rustic table arrangement'] },
      { subject: 'a silver telescope tripod, a brass astrolabe, a star chart scroll, and a warm lantern on a wooden balcony', objects: ['telescope', 'astrolabe', 'star chart', 'lantern'], attrs: ['polished brass', 'parchment'], spatial: ['telescope behind table objects'] },
      { subject: 'five nested Russian matryoshka wooden dolls lined cleanly from tallest to smallest on an oak shelf', objects: ['five wooden dolls', 'oak shelf'], attrs: ['hand-painted folk colors', 'graduated heights'], spatial: ['strict tallest-to-smallest horizontal line'] },
      { subject: 'a copper French press, two double-walled espresso glasses, a ceramic sugar bowl, and a silver spoon on marble', objects: ['French press', 'two glasses', 'sugar bowl', 'spoon'], attrs: ['copper frame', 'clear glass'], spatial: ['grouped tray arrangement'] },
      { subject: 'a white ceramic teapot on a tray with a green matcha tin, a bamboo scoop, and a small dish of sesame sweets', objects: ['teapot', 'matcha tin', 'bamboo scoop', 'dish'], attrs: ['white glaze', 'matte green tin'], spatial: ['rectangular wooden tray composition'] },
      { subject: 'a red bicycle leaning against a stone wall beside a wooden crate of sunflowers and a striped canvas tote', objects: ['red bicycle', 'wooden crate', 'sunflowers', 'tote bag'], attrs: ['gloss red frame', 'bright yellow petals'], spatial: ['bike behind crate and bag'] },
      { subject: 'three glass flasks holding cobalt blue, amber gold, and emerald green liquids in front of a wooden rack', objects: ['three glass flasks', 'wooden rack'], attrs: ['transparent colored liquids'], spatial: ['three flasks side by side foreground'] },
      { subject: 'a black cast-iron skillet holding roasted cherry tomatoes beside a wooden salt cellar and fresh garlic bulb', objects: ['cast-iron skillet', 'tomatoes', 'salt cellar', 'garlic'], attrs: ['seasoned iron', 'red tomatoes'], spatial: ['skillet left, cellar & garlic right'] },
      { subject: 'a bronze compass, an antique brass pocket watch, and three sea shells resting on weathered driftwood', objects: ['compass', 'pocket watch', 'three shells', 'driftwood'], attrs: ['patinated bronze', 'spiral shells'], spatial: ['clustered along driftwood grain'] },
      { subject: 'a mechanical typewriter with a half-typed white page flanked by a ceramic coffee cup and stacked dictionaries', objects: ['typewriter', 'paper', 'coffee cup', 'books'], attrs: ['vintage matte black keys'], spatial: ['typewriter center, cup left, books right'] },
      { subject: 'an easel holding an unfinished seascape painting beside a wooden palette of oil paints and six brushes in a jar', objects: ['easel', 'painting', 'palette', 'jar of brushes'], attrs: ['vibrant oil dabs'], spatial: ['easel upright left, palette & jar right'] },
      { subject: 'two origami paper cranes—one crimson and one gold—perched beside a calligraphy inkstone and bamboo brush', objects: ['crimson crane', 'gold crane', 'inkstone', 'brush'], attrs: ['folded washi paper', 'black slate'], spatial: ['cranes foreground left of inkstone'] },
      { subject: 'a polished stainless chef knife resting diagonally across a walnut board beside whole lemons, thyme sprigs, and olive oil', objects: ['chef knife', 'walnut board', 'lemons', 'oil bottle'], attrs: ['bright citrus yellow', 'Damascus steel'], spatial: ['knife across center board'] },
      { subject: 'three vintage hardcover astronomy books stacked horizontally with a small brass armillary sphere resting on top', objects: ['three books', 'armillary sphere'], attrs: ['cloth bindings', 'gilded rings'], spatial: ['sphere perched cleanly atop stack'] },
      { subject: 'a white ceramic owl figurine sitting between two potted jade succulents on a sunlit window sill', objects: ['ceramic owl', 'two succulents'], attrs: ['gloss white ceramic', 'fleshy green leaves'], spatial: ['owl strictly centered between plants'] },
      { subject: 'a canvas backpack, stainless thermos, folded paper map, and black hiking boots on a wooden cabin bench', objects: ['backpack', 'thermos', 'map', 'boots'], attrs: ['tan canvas', 'worn leather boots'], spatial: ['items spaced naturally along bench'] },
      { subject: 'a crystal prism splitting sunlight onto white paper next to a brass magnifying glass and wooden ruler', objects: ['crystal prism', 'magnifying glass', 'ruler'], attrs: ['rainbow spectrum cast on paper'], spatial: ['prism casting spectrum beside tools'] },
      { subject: 'a clay amphora, three ripe pomegranates (one cut open), and an olive branch on rough limestone', objects: ['clay amphora', 'pomegranates', 'olive branch'], attrs: ['ruby seeds', 'silver-green leaves'], spatial: ['amphora rear left, fruit front right'] },
      { subject: 'a sleek aluminum laptop, wireless mechanical mouse, stoneware mug, and potted cactus on a clean ash wood desk', objects: ['laptop', 'mouse', 'mug', 'cactus'], attrs: ['minimalist aluminum', 'natural wood'], spatial: ['workspace arrangement'] },
      { subject: 'a red violin case open beside a brass trumpet, sheet music folder, and wooden rosin box on parquet floor', objects: ['violin case', 'trumpet', 'music folder', 'rosin box'], attrs: ['velvet lining', 'lacquered brass'], spatial: ['open case center, trumpet right'] },
      { subject: 'two ceramic Ramen bowls with chopsticks resting on rims beside a cast-iron tea kettle and soy cruet', objects: ['two bowls', 'chopsticks', 'tea kettle', 'soy cruet'], attrs: ['speckled stoneware', 'steam curls'], spatial: ['two bowls foreground, kettle behind'] },
      { subject: 'a slate chessboard set mid-game with carved sandalwood pieces beside two crystal glasses and a leather dice cup', objects: ['chessboard', 'pieces', 'two glasses', 'dice cup'], attrs: ['carved wood', 'heavy crystal'], spatial: ['board center, glasses right'] },
      { subject: 'a small wooden sailboat model behind a brass sextant and a coiled hemp rope on varnished mahogany', objects: ['model sailboat', 'sextant', 'coiled rope'], attrs: ['white cloth sails', 'polished mahogany'], spatial: ['boat background, sextant & rope foreground'] },
      { subject: 'three colorful glass marbles—cobalt, emerald, and ruby—casting caustic light spots onto a white linen sheet', objects: ['three marbles', 'linen sheet'], attrs: ['bright caustic refractions'], spatial: ['triangle spacing foreground'] },
      { subject: 'a pair of binoculars, a leather birding field guide, a wooden whistle, and a wool cap on a mossy cedar stump', objects: ['binoculars', 'field guide', 'whistle', 'wool cap'], attrs: ['forest green', 'moss texture'], spatial: ['arranged across flat stump top'] },
      { subject: 'a ceramic fruit bowl holding yellow bananas, green Granny Smith apples, and dark purple grapes beside a butter knife', objects: ['fruit bowl', 'bananas', 'apples', 'grapes', 'knife'], attrs: ['vivid natural skins'], spatial: ['bowl filled high, knife foreground'] },
      { subject: 'a white plaster bust sculpture, a rolled canvas, charcoal sticks, and a tin of kneaded erasers on a studio cart', objects: ['plaster bust', 'rolled canvas', 'charcoal sticks', 'eraser tin'], attrs: ['matte chalky white', 'dark charcoal'], spatial: ['bust left, drawing supplies right'] },
      { subject: 'a round oak clock face without hands beside tiny brass gears, a precision screwdriver, and a magnifying lamp', objects: ['clock dial', 'gears', 'screwdriver', 'lamp'], attrs: ['exposed horology parts'], spatial: ['workbench repair layout'] }
    ]
  },
  realistic_environments: {
    defaultMode: 'photorealistic',
    templates: [
      {
        prefix: 'Immersive real-world environmental photograph capturing',
        lighting: 'authentic multi-source ambient and practical lighting with physically accurate shadows and bounce light',
        perspective: 'wide natural architectural/human eye-level perspective with deep spatial realism'
      },
      {
        prefix: 'Candid documentary environmental scene inside',
        lighting: 'rich atmospheric daylight or warm interior tungsten balance with coherent reflections',
        perspective: 'natural 35mm documentary viewpoint'
      }
    ],
    subjects: [
      { subject: 'a rain-slicked quiet Kyoto wooden alleyway at blue hour with glowing paper lanterns reflected in puddles', objects: ['wooden machiya houses', 'paper lanterns', 'wet cobblestones'], attrs: ['warm lantern glow', 'mirror puddles'], spatial: ['narrow lane receding into mist'] },
      { subject: 'a sun-drenched historic European library reading room with floor-to-ceiling oak bookshelves and green banker lamps', objects: ['bookshelves', 'reading tables', 'green lamps'], attrs: ['dust motes in sunbeams', 'polished oak'], spatial: ['long central aisle perspective'] },
      { subject: 'a traditional Japanese woodworking studio filled with hand planes, neatly hung chisels, and cedar shavings on floor', objects: ['workbenches', 'hand tools', 'wood shavings'], attrs: ['warm natural side windows'], spatial: ['cluttered organized craftsman shop'] },
      { subject: 'a sunlit Scandinavian kitchen with pale birch cabinets, marble island, copper cookware, and fresh herbs on windowsill', objects: ['kitchen island', 'birch cabinets', 'herbs', 'pans'], attrs: ['airy morning daylight'], spatial: ['wide interior across island'] },
      { subject: 'a bustling Moroccan spice market stall stacked with conical pyramids of saffron, turmeric, and crimson paprika', objects: ['spice cones', 'woven baskets', 'brass scoops'], attrs: ['saturated natural pigments', 'dappled awning light'], spatial: ['tight foreground stacks receding into alley'] },
      { subject: 'a calm glass greenhouse atrium filled with lush tropical ferns, monstera, and beaded condensation on panes', objects: ['greenhouse glass', 'ferns', 'terrarium benches'], attrs: ['filtered overcast light'], spatial: ['stone path winding through foliage'] },
      { subject: 'an early-morning Parisian corner bakery cafe with flaky croissants in warm glass display cases and outdoor bistro chairs', objects: ['pastry display', 'bistro chairs', 'chalkboard'], attrs: ['golden morning sunbeam'], spatial: ['looking from sidewalk toward warm interior'] },
      { subject: 'a quiet hospital diagnostic MRI suite with clean curved panels, diffused cove lighting, and glass control window', objects: ['MRI scanner', 'patient table', 'glass control room'], attrs: ['sterile white-blue calming palette'], spatial: ['centered wide clean room view'] },
      { subject: 'a cozy Nordic mountain timber cabin interior with wool rugs, cast-iron hearth fire, and snow-covered pines outside', objects: ['hearth', 'armchair', 'glass window', 'snowy pines'], attrs: ['warm amber vs cool snow light'], spatial: ['interior foreground framing snowy window'] },
      { subject: 'a high-ceilinged ceramic pottery studio with drying shelves of unglazed stoneware bowls and sunlit splash-stained tables', objects: ['drying shelves', 'ceramic bowls', 'wheel'], attrs: ['dusty clay textures'], spatial: ['depth along rows of pots'] },
      { subject: 'a sunlit botanical apothecary shop lined with amber apothecary bottles, dried herb bundles, and oak apothecary drawers', objects: ['apothecary drawers', 'amber bottles', 'herb bundles'], attrs: ['handwritten paper labels'], spatial: ['counter foreground, tall shelves behind'] },
      { subject: 'an industrial loft architecture studio with rolled drawings, physical basswood scale models, and large steel-mullioned windows', objects: ['drafting tables', 'architectural models', 'steel windows'], attrs: ['bright diffused north light'], spatial: ['looking diagonally across studio floor'] },
      { subject: 'a sunlit stone-walled Tuscan wine cellar lined with stacked French oak barrels along vaulted brick arches', objects: ['oak barrels', 'brick arches', 'stone floor'], attrs: ['cool dappled cellar light'], spatial: ['symmetric aisle between barrel racks'] },
      { subject: 'a contemporary museum sculpture gallery with polished terrazzo floor, white skylights, and dark bronze modern sculpture', objects: ['terrazzo floor', 'bronze sculpture', 'skylights'], attrs: ['soft overhead museum wash'], spatial: ['gallery expanse anchored by sculpture'] },
      { subject: 'an authentic Swiss mechanical watchmaking workshop desk positioned beside a large alpine valley window', objects: ['watchmaking bench', 'tray tools', 'alpine view'], attrs: ['bright natural bench light'], spatial: ['foreground bench, valley background'] },
      { subject: 'a rainy London cobblestone bookshop exterior at twilight with warm yellow window light glowing onto wet flagstones', objects: ['bookshop storefront', 'rainy pavement', 'book displays'], attrs: ['cozy amber glow', 'wet reflections'], spatial: ['three-quarter street facade'] },
      { subject: 'an active marine research vessel bridge filled with glowing nautical radar charts and rain-streaked panoramic glass', objects: ['ship helm', 'radar monitors', 'stormy ocean'], attrs: ['dark blue bridge gauges'], spatial: ['looking past instruments toward bow'] },
      { subject: 'a clean modular modern elementary science classroom with lab tables, glassware cabinets, and solar system models', objects: ['lab benches', 'cabinets', 'models'], attrs: ['bright welcoming daylight'], spatial: ['aisle between tidy desks'] },
      { subject: 'a traditional Indian brass and textile workshop courtyard shaded by arched sandstone verandas', objects: ['sandstone courtyard', 'woven textiles', 'brass vessels'], attrs: ['high-contrast dappled courtyard sun'], spatial: ['across open tiled courtyard'] },
      { subject: 'a sleek minimalist recording studio control room with analog mixing console, wooden acoustic diffusers, and studio monitors', objects: ['mixing console', 'acoustic panels', 'monitors'], attrs: ['warm LED console glow'], spatial: ['centered behind engineer desk'] },
      { subject: 'a quiet early morning commuter train station platform in Zurich under arched steel-and-glass train shed', objects: ['platform', 'train shed roof', 'departures board'], attrs: ['cool silver morning light'], spatial: ['receding platform lines'] },
      { subject: 'an atmospheric stone-hearth artisan bread bakery with stacked wooden peels and cooling racks of golden boules', objects: ['stone oven', 'bread racks', 'wooden peels'], attrs: ['steam & warm oven glow'], spatial: ['oven left, racks foreground right'] },
      { subject: 'a contemporary rooftop urban garden overlooking sunlit brick city apartments with raised cedar planters and cafe string lights', objects: ['cedar planters', 'tomato plants', 'brick skyline'], attrs: ['late afternoon warm sun'], spatial: ['planter path toward skyline'] },
      { subject: 'an oceanographic aquarium tunnel viewing gallery illuminated by deep cerulean water and schooling silver fish', objects: ['acrylic tunnel', 'schooling fish', 'silhouetted floor'], attrs: ['water ripple caustics'], spatial: ['curved tunnel receding'] },
      { subject: 'a sunlit alpine mountain hut dining room with long pine tables, enamel mugs, and panoramic snow ridge windows', objects: ['pine tables', 'enamel mugs', 'windows'], attrs: ['bright high-altitude light'], spatial: ['angled toward snow view'] },
      { subject: 'a tranquil tea house tatami room overlooking a bamboo courtyard with sliding shoji screens gently ajar', objects: ['tatami mats', 'low tea table', 'bamboo courtyard'], attrs: ['soft diffused shoji glow'], spatial: ['floor-level tranquil perspective'] },
      { subject: 'a clean aerospace satellite integration cleanroom with technicians in white bunny suits working around gold foil thermal blankets', objects: ['cleanroom walls', 'gold Kapton foil', 'workstands'], attrs: ['bright uniform clean lighting'], spatial: ['wide laboratory perspective'] },
      { subject: 'a sunlit antique map and print restoration room with flat oak drawers and illuminated magnifying glass arm', objects: ['map drawers', 'antique maps', 'magnifying lamp'], attrs: ['calm daylight shadows'], spatial: ['angled desk overview'] },
      { subject: 'a desert solar research field control station surrounded by gleaming heliostat mirrors focusing light onto a central tower', objects: ['control glasshouse', 'heliostat field', 'central tower'], attrs: ['crisp desert sky'], spatial: ['foreground terrace overlooking mirrors'] },
      { subject: 'a quiet stone cloister courtyard garden in Barcelona with orange trees, mossy fountain, and arched colonnade', objects: ['cloister arches', 'orange trees', 'stone fountain'], attrs: ['warm Mediterranean shadows'], spatial: ['looking diagonally through colonnade'] },
      { subject: 'a crisp darkroom photography lab illuminated cleanly by warm amber safelight revealing hanging 35mm film strips', objects: ['enlarger', 'film strips', 'developing trays'], attrs: ['amber safelight reflections'], spatial: ['side view along wet sink'] },
      { subject: 'a modern bicycle repair cooperative workshop with truing stands, pegboard wrenches, and hung gravel frames', objects: ['repair stand', 'tools pegboard', 'bicycle frames'], attrs: ['clear overhead shop lights'], spatial: ['foreground bike in stand'] },
      { subject: 'a tranquil sunlit conservatory piano room featuring a matte black grand piano beside tall garden French doors', objects: ['grand piano', 'French doors', 'hardwood parquet'], attrs: ['long natural afternoon rays'], spatial: ['three-quarter side view of piano'] },
      { subject: 'a crisp indoor botanical seed vault hallway cooled with frosted stainless shelving and numbered aluminum canisters', objects: ['metal racks', 'seed canisters', 'frost accents'], attrs: ['cool industrial LED strip light'], spatial: ['central symmetrical aisle'] },
      { subject: 'an authentic harbor fish market dock at sunrise with wooden crates, crushed ice, and moored trawlers behind', objects: ['wooden crates', 'ice', 'moored boats'], attrs: ['pink-gold dawn sky'], spatial: ['foreground crates, boats in harbor'] }
    ]
  },
  artistic_cinematic: {
    defaultMode: 'cinematic',
    templates: [
      {
        prefix: 'Expressive artistic and cinematic composition portraying',
        lighting: 'dramatic chiaroscuro or volumetric rim lighting with rich atmospheric separation',
        perspective: 'anamorphic filmic or stylized painterly camera angle'
      },
      {
        prefix: 'Masterpiece fine-art or stylized 3D visual creation depicting',
        lighting: 'curated moody color grading and coherent light falloff without messy artifacts',
        perspective: 'deliberate dynamic depth framing'
      }
    ],
    subjects: [
      { subject: 'an oil painting in thick impasto brushwork of a weathered lighthouse facing turquoise Atlantic storm swells', objects: ['lighthouse', 'storm waves', 'rocky point'], attrs: ['textured palette-knife impasto'], spatial: ['lighthouse standing off-center left'] },
      { subject: 'a cinematic 35mm film still of a lone traveler holding a brass lantern before an ancient mossy forest shrine gate', objects: ['traveler', 'brass lantern', 'torii gate'], attrs: ['anamorphic rain mist', 'teal-amber grading'], spatial: ['character small against towering gate'] },
      { subject: 'a detailed isometric 3D diorama of a whimsical cross-section clockmaker cottage built inside a hollow oak stump', objects: ['oak stump cottage', 'clock gears', 'tiny chimney'], attrs: ['warm miniature clay-and-wood shaders'], spatial: ['45-degree clean isometric cutout'] },
      { subject: 'a crisp gouache editorial book illustration of a brass submarine exploring glowing giant kelp spires', objects: ['brass submarine', 'kelp spires', 'schools of fish'], attrs: ['flat matte gouache pigment', 'clean shapes'], spatial: ['sub diving diagonally through kelp'] },
      { subject: 'a dramatic baroque chiaroscuro oil portrait of an astronomer examining a brass celestial globe by single candlelight', objects: ['astronomer', 'celestial globe', 'candle'], attrs: ['Rembrandt warm shadow falloff'], spatial: ['tight three-quarter studio frame'] },
      { subject: 'a delicate Japanese sumi-e ink wash and pale mineral watercolor of misty pine mountains and a tiny wooden boat', objects: ['mountains', 'pine branches', 'wooden boat'], attrs: ['generous negative rice-paper space'], spatial: ['minimalist misty composition'] },
      { subject: 'a vibrant retro-futuristic 1970s architectural illustration of a cantilevered desert solar observatory', objects: ['desert observatory', 'sculpted concrete', 'cacti'], attrs: ['screenprint grain', 'terracotta and sky teal'], spatial: ['low heroic horizon view'] },
      { subject: 'a stylized Pixar-inspired 3D render of a shy copper desk lamp peeking curiously over stacked dusty encyclopedias', objects: ['copper desk lamp', 'book stack', 'pencils'], attrs: ['warm subsurface glow', 'clean bevels'], spatial: ['lamp arched foreground'] },
      { subject: 'an atmospheric noir cinema still of a vintage fedora detective standing beside a classic car under streetlamp mist', objects: ['detective', 'vintage car', 'streetlamp'], attrs: ['high-contrast black and silver monochrome'], spatial: ['wet asphalt reflection framing'] },
      { subject: 'an intricate Art Nouveau botanical poster composition framing a white swan amidst golden irises and curving reeds', objects: ['white swan', 'golden irises', 'decorative arch'], attrs: ['Mucha-inspired organic ink linework'], spatial: ['symmetrical arch composition'] },
      { subject: 'a rich watercolor architectural sketch with fine ink linework of Venetian gondolas moored along weathered palazzos', objects: ['gondolas', 'canal', 'palazzos'], attrs: ['loose wet-on-wet washes', 'fountain pen lines'], spatial: ['canal curving past bridge'] },
      { subject: 'a dramatic wide cinematic matte painting of an ancient cliffside library built across waterfall bridges', objects: ['cliffside towers', 'stone bridges', 'waterfalls'], attrs: ['epic scale', 'god rays through mist'], spatial: ['sweeping foreground ledge view'] },
      { subject: 'a crisp low-poly faceted 3D sculpture render of an origami red fox standing beneath geometric white birch trees', objects: ['low-poly fox', 'geometric birch trees'], attrs: ['matte paper facets', 'soft ambient occlusion'], spatial: ['fox centered in forest clearing'] },
      { subject: 'a glowing stained-glass mosaic panel artwork portraying an owl perched amid autumn oak leaves and crescent moon', objects: ['owl mosaic', 'oak leaves', 'crescent moon'], attrs: ['dark lead cames', 'rich jewel glass hues'], spatial: ['framed rectangular medallion'] },
      { subject: 'a poetic studio silhouette cinema shot of two dancers leaping across a misty sunlit theater stage', objects: ['two dancers', 'stage dust', 'spotlight'], attrs: ['clean rim silhouette', 'dusty light cone'], spatial: ['mid-leap horizontal balance'] },
      { subject: 'a bold Bauhaus modernist geometric poster composition of overlapping primary-colored spheres, cones, and arches', objects: ['geometric arches', 'sphere', 'cone'], attrs: ['crimson', 'cobalt', 'ochre', 'cream paper'], spatial: ['balanced asymmetrical grid'] },
      { subject: 'a hand-crafted wooden marionette workshop rendered in warm stop-motion claymation cinematic texture', objects: ['marionette puppet', 'workbench', 'paint pots'], attrs: ['tactile thumbprints', 'shallow tilt-shift blur'], spatial: ['puppet propped center'] },
      { subject: 'an ethereal cyanotype Prussian-blue botanical blueprint print of pressed fern fronds and wild poppy seedpods', objects: ['fern fronds', 'poppy seedpods'], attrs: ['deep Prussian blue paper', 'crisp white silhouettes'], spatial: ['balanced herbarium flat lay'] },
      { subject: 'a sweeping cinematic widescreen shot of a hot air balloon drifting over mist-veiled Cappadocia fairy chimneys at dawn', objects: ['hot air balloon', 'rock chimneys', 'dawn mist'], attrs: ['burners glowing softly inside envelope'], spatial: ['balloon foreground left, valley right'] },
      { subject: 'a detailed technical cutaway illustration in vintage mid-century encyclopedia style of an ocean research submarine', objects: ['submarine cutaway', 'bunk', 'sonar room', 'engine'], attrs: ['clean ink stippling', 'muted retro fills'], spatial: ['horizontal cross-section diagram'] },
      { subject: 'a luminous Ukiyo-e woodblock print reinterpretation of a serene mountain lake crossed by wooden bridges under snow', objects: ['lake', 'wooden bridges', 'snow pines'], attrs: ['flat woodblock gradients', 'bold keyblock lines'], spatial: ['diagonal bridges foreground to pavilion'] },
      { subject: 'a dramatic cyberpunk-free neo-Tokyo rain cinema shot of a classic stainless ramen cart steaming cleanly under warm signage', objects: ['ramen cart', 'chef silhouette', 'steam'], attrs: ['warm tungsten vs wet slate blue'], spatial: ['sidewalk 35mm medium-wide shot'] },
      { subject: 'a refined botanical copperplate engraving hand-tinted in watercolor showing a pineapple plant with roots and cross-section', objects: ['pineapple plant', 'roots', 'fruit cross-section'], attrs: ['fine crosshatching', 'ivory paper'], spatial: ['centered botanical specimen plate'] },
      { subject: 'an expressive charcoal and chalk on toned grey paper study of a galloping Andalusian horse', objects: ['galloping horse'], attrs: ['vigorous gestural strokes', 'white chalk highlights'], spatial: ['dynamic diagonal silhouette'] },
      { subject: 'a gleaming 3D architectural maquette render carved entirely from pale basswood and frosted acrylic of a hillside museum', objects: ['basswood model', 'topographic contours', 'acrylic roofs'], attrs: ['soft studio table lighting'], spatial: ['clean 35-degree tabletop maquette angle'] },
      { subject: 'a moody cinematic close-up still of rain droplets racing down a vintage train compartment window over blurred amber hills', objects: ['train window', 'raindrops', 'distant hills'], attrs: ['shallow focus on glass droplets'], spatial: ['window frame left edge'] },
      { subject: 'a crisp vector-style flat editorial travel poster illustrating golden tram cars climbing past terracotta rooftops', objects: ['tram car', 'terracotta roofs', 'bay'], attrs: ['bold flat color planes', 'clean geometry'], spatial: ['diagonal street climbing up poster'] },
      { subject: 'an intricate paper-cut light-box diorama silhouette showing layered deer and pine forests illuminated warmly from behind', objects: ['paper layers', 'deer silhouettes', 'pines'], attrs: ['6 depth planes', 'warm backlit gradient'], spatial: ['layered shadowbox tunnel'] },
      { subject: 'a dramatic sci-fi cinema still of an astronaut standing inside a vast sunlit ancient cavern holding an illuminated scanner', objects: ['astronaut', 'cavern stalactites', 'sun shaft'], attrs: ['realistic dust beams', 'detailed visor'], spatial: ['tiny figure foreground right'] },
      { subject: 'a joyful tempera folk-art village harvest festival scene with warm orchard trees, musicians, and dancing figures', objects: ['orchard trees', 'musicians', 'dancers'], attrs: ['flattish rhythmic perspective', 'ochre & teal'], spatial: ['panoramic frieze layout'] },
      { subject: 'a minimalist studio 3D glass sculpture render of twisting translucent emerald ribbon refracting crisp white caustics', objects: ['glass ribbon', 'caustics'], attrs: ['physically accurate dispersion', 'clean white pedestal'], spatial: ['centered sculptural spiral'] },
      { subject: 'a classic golden-age adventure matte painting of a brass zeppelin moored calmly atop an alpine granite spire', objects: ['airship', 'mooring tower', 'alpine spire'], attrs: ['sunlit cumulus clouds', 'warm varnish palette'], spatial: ['zeppelins suspended right of spire'] },
      { subject: 'an atmospheric pastel chalk drawing of moonlight shimmering across a quiet moored rowboat on dark reeds', objects: ['rowboat', 'moonlight ripples', 'reeds'], attrs: ['velvety pastel tooth', 'indigo & silver'], spatial: ['boat foreground left'] },
      { subject: 'a sleek isometric 3D game environment tile showing a sunlit coral tidepool island with miniature lighthouse and pier', objects: ['tidepool island', 'miniature lighthouse', 'wooden pier'], attrs: ['hand-painted stylized PBR'], spatial: ['clean square isometric diorama'] },
      { subject: 'an expressive ink-and-wash urban sketch of an outdoor flower market beneath striped canvas awnings', objects: ['flower buckets', 'striped awnings', 'shoppers'], attrs: ['energetic ink contours', 'bright washes'], spatial: ['loose eye-level street perspective'] }
    ]
  }
};

function buildVisualEvaluationDataset(): VisualEvaluationSample[] {
  const dataset: VisualEvaluationSample[] = [];
  const categories = Object.keys(DOMAIN_SEEDS) as VisualCategory[];

  for (const cat of categories) {
    const spec = DOMAIN_SEEDS[cat];
    let idxInCat = 0;
    // 35 subjects * 2 templates = 70 distinct prompts per category => 8 * 70 = 560 prompts!
    for (let tIdx = 0; tIdx < spec.templates.length; tIdx++) {
      const tmpl = spec.templates[tIdx];
      for (let sIdx = 0; sIdx < spec.subjects.length; sIdx++) {
        const subj = spec.subjects[sIdx];
        idxInCat++;
        const id = `${cat}_${String(idxInCat).padStart(3, '0')}`;
        const prompt = `${tmpl.prefix} ${subj.subject}, ${tmpl.lighting}, ${tmpl.perspective}.`;
        dataset.push({
          id,
          category: cat,
          categoryLabel: VISUAL_CATEGORY_LABELS[cat],
          prompt,
          recommendedMode: spec.defaultMode,
          expectedObjects: subj.objects,
          expectedAttributes: subj.attrs,
          spatialConstraints: subj.spatial,
          lightingExpectation: tmpl.lighting,
          perspectiveExpectation: tmpl.perspective
        });
      }
    }
  }

  return dataset;
}

export const VISUAL_EVALUATION_DATASET: VisualEvaluationSample[] = buildVisualEvaluationDataset();

export function getVisualDatasetSummary() {
  const counts: Record<VisualCategory, number> = {
    objects_products: 0,
    animals_humans: 0,
    vehicles_buildings: 0,
    nature_landscapes: 0,
    science_technology: 0,
    multi_object: 0,
    realistic_environments: 0,
    artistic_cinematic: 0
  };
  for (const item of VISUAL_EVALUATION_DATASET) {
    counts[item.category]++;
  }
  return {
    totalPrompts: VISUAL_EVALUATION_DATASET.length,
    categoryCounts: Object.entries(counts).map(([category, count]) => ({
      category: category as VisualCategory,
      label: VISUAL_CATEGORY_LABELS[category as VisualCategory],
      count
    }))
  };
}
