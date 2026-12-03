// src/data/trafficHullMarkers.js
//
// PLIK GENEROWANY — node scripts/znaczniki-ruchu-3d.mjs (nie edytuj ręcznie).
// Znaczniki kadłubów ruchu v2 na maskach z rzutu modelu 3D (sprite = rzut modelu, src/data/trafficHullLayouts.js), px
// PNG od środka płótna, y w dół = prawa burta. Czytają: hardpointEditorDefaults.js (side, hardpoints), shipBridge.js
// (bridge), reactorCores.js (core), fuelTanks.js (fuel), cargoBays.js i cargoContainers.js (cargo).
export const TRAFFIC_HULL_MARKERS = Object.freeze({
  inter_station_shuttle: Object.freeze({
    bridge: Object.freeze({"x":92,"y":0,"w":331.1,"h":177.4,"level":1}),
    side: Object.freeze([["side_front_left",348,-102,"upper_left"],["side_front_right",348,90,"upper_right"],["side_rear_left",-268,-98,"lower_left"],["side_rear_right",-268,87,"lower_right"]]),
    core: Object.freeze({"x":-192,"y":-3,"r":122,"hr":73.9,"tier":"R1"}),
    fuel: Object.freeze({"x":-424,"y":133,"r":77.6}),
    cargo: Object.freeze({"bay":{"x":-41,"y":-6,"w":457,"h":207},"bayW":308,"bayH":266,"grid":{"x":[609,928],"w":138,"y":[334,457],"h":84},"tiers":1,"hull":{"x0":416,"y0":257,"x1":1355,"y1":618},"beamPx":361})
  }),
  crew_shuttle: Object.freeze({
    bridge: Object.freeze({"x":92,"y":0,"w":331.1,"h":177.4,"level":1}),
    side: Object.freeze([["side_front_left",348,-102,"upper_left"],["side_front_right",348,90,"upper_right"],["side_rear_left",-268,-98,"lower_left"],["side_rear_right",-268,87,"lower_right"]]),
    core: Object.freeze({"x":-192,"y":-3,"r":122,"hr":73.9,"tier":"R1"}),
    fuel: Object.freeze({"x":-424,"y":133,"r":77.6})
  }),
  container_ship: Object.freeze({
    bridge: Object.freeze({"x":513,"y":0,"w":238.8,"h":125.1,"level":2}),
    side: Object.freeze([["side_front_left",659,-122,"upper_left"],["side_front_right",659,122,"upper_right"],["side_rear_left",-771,-88,"lower_left"],["side_rear_right",-771,88,"lower_right"]]),
    core: Object.freeze({"x":-298,"y":-1,"r":80.8,"hr":45.5,"tier":"R2"}),
    fuel: Object.freeze({"x":-85,"y":-51,"r":67.1}),
    cargo: Object.freeze({"bay":{"x":33,"y":0,"w":674,"h":256},"bayW":690,"bayH":258,"grid":{"x":[581,747,956,1122],"w":147,"y":[316,482],"h":89},"tiers":2,"hull":{"x0":45,"y0":301,"x1":1743,"y1":588},"beamPx":287})
  }),
  crew_liner: Object.freeze({
    bridge: Object.freeze({"x":513,"y":0,"w":238.8,"h":125.1,"level":2}),
    side: Object.freeze([["side_front_left",659,-122,"upper_left"],["side_front_right",659,122,"upper_right"],["side_rear_left",-771,-88,"lower_left"],["side_rear_right",-771,88,"lower_right"]]),
    core: Object.freeze({"x":-298,"y":-1,"r":80.8,"hr":45.5,"tier":"R2"}),
    fuel: Object.freeze({"x":-85,"y":-51,"r":67.1})
  }),
  long_haul_freighter: Object.freeze({
    bridge: Object.freeze({"x":603,"y":0,"w":138,"h":72.3,"level":2}),
    side: Object.freeze([["side_front_left",703,-82,"upper_left"],["side_front_right",703,82,"upper_right"],["side_rear_left",-767,-59,"lower_left"],["side_rear_right",-767,59,"lower_right"]]),
    core: Object.freeze({"x":-460,"y":-23,"r":47.6,"hr":26.3,"tier":"R2"}),
    fuel: Object.freeze({"x":-350,"y":21,"r":49.3}),
    cargo: Object.freeze({"bay":{"x":22,"y":0,"w":972,"h":174},"bayW":552,"bayH":176,"grid":{"x":[419,532,675,788,931,1044,1187,1300],"w":100,"y":[356,470],"h":61},"tiers":2,"hull":{"x0":53,"y0":345,"x1":1724,"y1":542},"beamPx":197})
  }),
  colony_liner: Object.freeze({
    bridge: Object.freeze({"x":603,"y":0,"w":138,"h":72.3,"level":2}),
    side: Object.freeze([["side_front_left",703,-82,"upper_left"],["side_front_right",703,82,"upper_right"],["side_rear_left",-767,-59,"lower_left"],["side_rear_right",-767,59,"lower_right"]]),
    core: Object.freeze({"x":-460,"y":-23,"r":47.6,"hr":26.3,"tier":"R2"}),
    fuel: Object.freeze({"x":-350,"y":21,"r":49.3})
  }),
  heavy_freighter: Object.freeze({
    bridge: Object.freeze({"x":623,"y":0,"w":147.8,"h":74.9,"level":6}),
    side: Object.freeze([["side_front_left",674,-154,"upper_left"],["side_front_right",674,154,"upper_right"],["side_rear_left",-777,-108,"lower_left"],["side_rear_right",-777,108,"lower_right"]]),
    core: Object.freeze({"x":-708,"y":-95,"r":14.8,"hr":29.6,"tier":"R6"}),
    fuel: Object.freeze({"x":-760,"y":-103,"r":12.8}),
    cargo: Object.freeze({"bay":{"x":34,"y":0,"w":993,"h":313},"bayW":688,"bayH":324,"grid":{"x":[416,531,677,793,939,1054,1200,1316],"w":102,"y":[287,354,470,537],"h":62},"tiers":2,"hull":{"x0":42,"y0":275,"x1":1749,"y1":612},"beamPx":337})
  }),
  tanker: Object.freeze({
    bridge: Object.freeze({"x":607,"y":0,"w":191.2,"h":99,"level":3}),
    side: Object.freeze([["side_front_left",650,-146,"upper_left"],["side_front_right",650,145,"upper_right"],["side_rear_left",-769,-100,"lower_left"],["side_rear_right",-769,99,"lower_right"]]),
    core: Object.freeze({"x":-482,"y":-22,"r":49.3,"hr":46.1,"tier":"R3"}),
    fuel: Object.freeze({"x":-464,"y":102,"r":42.5})
  }),
  heavy_harvester: Object.freeze({
    bridge: Object.freeze({"x":612,"y":0,"w":207,"h":108.4,"level":2}),
    side: Object.freeze([["side_front_left",656,-144,"upper_left"],["side_front_right",656,144,"upper_right"],["side_rear_left",-785,-97,"lower_left"],["side_rear_right",-785,97,"lower_right"]]),
    core: Object.freeze({"x":-447,"y":-23,"r":73.9,"hr":39.4,"tier":"R2"}),
    fuel: Object.freeze({"x":-288,"y":61,"r":73.9})
  }),
  belter: Object.freeze({
    bridge: Object.freeze({"x":324,"y":-1,"w":276,"h":157.7,"level":1}),
    side: Object.freeze([["side_front_left",413,-157,"upper_left"],["side_front_right",416,154,"upper_right"],["side_rear_left",-573,-200,"lower_left"],["side_rear_right",-573,199,"lower_right"]]),
    core: Object.freeze({"x":-54,"y":-30,"r":88.7,"hr":49.3,"tier":"R1"}),
    fuel: Object.freeze({"x":-274,"y":85,"r":67.1})
  }),
  surveyor: Object.freeze({
    bridge: Object.freeze({"x":444,"y":-1,"w":258.7,"h":147.8,"level":1}),
    side: Object.freeze([["side_front_left",558,-191,"upper_left"],["side_front_right",558,189,"upper_right"],["side_rear_left",-699,-264,"lower_left"],["side_rear_right",-699,262,"lower_right"]]),
    core: Object.freeze({"x":-474,"y":-3,"r":114.8,"hr":46.2,"tier":"R1"}),
    fuel: Object.freeze({"x":-9,"y":97,"r":79.9})
  }),
  refinery_tender: Object.freeze({
    bridge: Object.freeze({"x":600,"y":0,"w":214.4,"h":110.9,"level":3}),
    side: Object.freeze([["side_front_left",642,-139,"upper_left"],["side_front_right",642,139,"upper_right"],["side_rear_left",-729,-95,"lower_left"],["side_rear_right",-729,95,"lower_right"]]),
    core: Object.freeze({"x":-444,"y":-3,"r":55.4,"hr":51.7,"tier":"R3"}),
    fuel: Object.freeze({"x":-353,"y":97,"r":45.1})
  }),
  salvage_hauler: Object.freeze({
    bridge: Object.freeze({"x":602,"y":0,"w":177.4,"h":92.9,"level":2}),
    side: Object.freeze([["side_front_left",645,-143,"upper_left"],["side_front_right",645,143,"upper_right"],["side_rear_left",-770,-97,"lower_left"],["side_rear_right",-770,97,"lower_right"]]),
    core: Object.freeze({"x":-453,"y":-18,"r":63.4,"hr":33.8,"tier":"R2"}),
    fuel: Object.freeze({"x":-333,"y":82,"r":62.1})
  }),
  work_zlomiarz: Object.freeze({
    bridge: Object.freeze({"x":618,"y":0,"w":174.9,"h":91.7,"level":2}),
    side: Object.freeze([["side_front_left",662,-148,"upper_left"],["side_front_right",662,147,"upper_right"],["side_rear_left",-789,-101,"lower_left"],["side_rear_right",-789,100,"lower_right"]]),
    core: Object.freeze({"x":-471,"y":-25,"r":62.5,"hr":33.3,"tier":"R2"}),
    fuel: Object.freeze({"x":-352,"y":65,"r":62.5})
  }),
  work_paszcza: Object.freeze({
    bridge: Object.freeze({"x":619,"y":0,"w":173.4,"h":88.9,"level":4}),
    side: Object.freeze([["side_front_left",664,-153,"upper_left"],["side_front_right",664,152,"upper_right"],["side_rear_left",-791,-106,"lower_left"],["side_rear_right",-791,105,"lower_right"]]),
    core: Object.freeze({"x":-540,"y":-34,"r":32.3,"hr":40,"tier":"R4"}),
    fuel: Object.freeze({"x":-774,"y":-89,"r":26.4})
  }),
  work_mlyn: Object.freeze({
    bridge: Object.freeze({"x":507,"y":-1,"w":232.8,"h":120.4,"level":3}),
    side: Object.freeze([["side_front_left",636,-229,"upper_left"],["side_front_right",636,227,"upper_right"],["side_rear_left",-790,-312,"lower_left"],["side_rear_right",-790,310,"lower_right"]]),
    core: Object.freeze({"x":-674,"y":-85,"r":60.2,"hr":56.2,"tier":"R3"}),
    fuel: Object.freeze({"x":-773,"y":-269,"r":50.2})
  }),
  work_rafineria: Object.freeze({
    bridge: Object.freeze({"x":619,"y":0,"w":162.3,"h":84,"level":3}),
    side: Object.freeze([["side_front_left",670,-149,"upper_left"],["side_front_right",670,149,"upper_right"],["side_rear_left",-790,-103,"lower_left"],["side_rear_right",-790,103,"lower_right"]]),
    core: Object.freeze({"x":-535,"y":-16,"r":42,"hr":39.2,"tier":"R3"}),
    fuel: Object.freeze({"x":-479,"y":-110,"r":41.7})
  }),
  work_rampowiec: Object.freeze({
    bridge: Object.freeze({"x":508,"y":-1,"w":167.6,"h":83.8,"level":5}),
    side: Object.freeze([["side_front_left",638,-237,"upper_left"],["side_front_right",638,235,"upper_right"],["side_rear_left",-795,-321,"lower_left"],["side_rear_right",-795,318,"lower_right"]]),
    core: Object.freeze({"x":-726,"y":-300,"r":23.3,"hr":37.2,"tier":"R5"}),
    fuel: Object.freeze({"x":-778,"y":-275,"r":23.3})
  }),
  work_dzwig: Object.freeze({
    bridge: Object.freeze({"x":507,"y":-1,"w":179.6,"h":92.9,"level":3}),
    side: Object.freeze([["side_front_left",635,-232,"upper_left"],["side_front_right",635,229,"upper_right"],["side_rear_left",-793,-315,"lower_left"],["side_rear_right",-793,312,"lower_right"]]),
    core: Object.freeze({"x":-724,"y":-255,"r":46.4,"hr":43.3,"tier":"R3"}),
    fuel: Object.freeze({"x":-776,"y":220,"r":41.7})
  }),
  construction_tug: Object.freeze({
    bridge: Object.freeze({"x":444,"y":-1,"w":230,"h":131.4,"level":1}),
    side: Object.freeze([["side_front_left",557,-190,"upper_left"],["side_front_right",557,188,"upper_right"],["side_rear_left",-675,-262,"lower_left"],["side_rear_right",-690,261,"lower_right"]]),
    core: Object.freeze({"x":-532,"y":-2,"r":96.1,"hr":41.1,"tier":"R1"}),
    fuel: Object.freeze({"x":-275,"y":-83,"r":85})
  }),
  repair_drone: Object.freeze({
    bridge: Object.freeze({"x":437,"y":-2,"w":358.4,"h":204.8,"level":1}),
    side: Object.freeze([["side_front_left",166,-163,"upper_left"],["side_front_right",166,160,"upper_right"],["side_rear_left",-670,-263,"lower_left"],["side_rear_right",-670,260,"lower_right"]]),
    core: Object.freeze({"x":-234,"y":-92,"r":132,"hr":80,"tier":"R1"}),
    fuel: Object.freeze({"x":-511,"y":34,"r":86.7})
  }),
  distress_beacon_ship: Object.freeze({
    bridge: Object.freeze({"x":498,"y":0,"w":207,"h":118.3,"level":1}),
    side: Object.freeze([["side_front_left",441,-144,"upper_left"],["side_front_right",441,143,"upper_right"],["side_rear_left",-537,-202,"lower_left"],["side_rear_right",-537,200,"lower_right"]]),
    core: Object.freeze({"x":-6,"y":41,"r":68.9,"hr":37,"tier":"R1"}),
    fuel: Object.freeze({"x":-417,"y":-11,"r":72.3})
  }),
  rescue_ship: Object.freeze({
    bridge: Object.freeze({"x":472,"y":-1,"w":310.5,"h":162.6,"level":2}),
    side: Object.freeze([["side_front_left",591,-206,"upper_left"],["side_front_right",591,204,"upper_right"],["side_rear_left",-735,-283,"lower_left"],["side_rear_right",-735,281,"lower_right"]]),
    core: Object.freeze({"x":-539,"y":-3,"r":110.9,"hr":59.1,"tier":"R2"}),
    fuel: Object.freeze({"x":-287,"y":-119,"r":87.6})
  }),
  pirate_raider: Object.freeze({
    bridge: Object.freeze({"x":-572,"y":-55,"w":258.7,"h":135.5,"level":2}),
    side: Object.freeze([["side_front_left",390,-279,"upper_left"],["side_front_right",390,168,"upper_right"],["side_rear_left",-596,-324,"lower_left"],["side_rear_right",-579,324,"lower_right"]]),
    core: Object.freeze({"x":-528,"y":-221,"r":91.8,"hr":49.3,"tier":"R2"}),
    fuel: Object.freeze({"x":-574,"y":37,"r":77.4}),
    hardpoints: Object.freeze({"pir_main_1":[160,7],"pir_main_2":[160,12],"pir_main_3":[-140,6],"pir_main_4":[-140,12],"pir_aux_5":[30,7],"pir_aux_6":[30,12],"pir_missile_7":[-110,7],"pir_missile_8":[-250,7]})
  }),
  smuggler: Object.freeze({
    bridge: Object.freeze({"x":-539,"y":-52,"w":230,"h":131.4,"level":1}),
    side: Object.freeze([["side_front_left",358,-255,"upper_left"],["side_front_right",358,151,"upper_right"],["side_rear_left",-549,-296,"lower_left"],["side_rear_right",-549,296,"lower_right"]]),
    core: Object.freeze({"x":-440,"y":96,"r":123.2,"hr":41.1,"tier":"R1"}),
    fuel: Object.freeze({"x":-481,"y":-203,"r":100.3}),
    hardpoints: Object.freeze({"smu_main_1":[500,99],"smu_main_2":[90,99],"smu_aux_3":[-250,76],"smu_aux_4":[-250,125]})
  }),
  bounty_hunter: Object.freeze({
    bridge: Object.freeze({"x":-603,"y":-59,"w":282.2,"h":147.8,"level":2}),
    side: Object.freeze([["side_front_left",416,-296,"upper_left"],["side_front_right",416,179,"upper_right"],["side_rear_left",-611,-343,"lower_left"],["side_rear_right",-611,343,"lower_right"]]),
    core: Object.freeze({"x":-554,"y":-243,"r":98.6,"hr":53.8,"tier":"R2"}),
    fuel: Object.freeze({"x":-600,"y":19,"r":94.4}),
    hardpoints: Object.freeze({"bou_main_1":[290,105],"bou_main_2":[-410,-45],"bou_main_3":[-410,225]})
  }),
  police_cutter: Object.freeze({
    bridge: Object.freeze({"x":191,"y":0,"w":276,"h":157.7,"level":1}),
    side: Object.freeze([["side_front_left",382,-266,"upper_left"],["side_front_right",382,158,"upper_right"],["side_rear_left",-721,-156,"lower_left"],["side_rear_right",-721,48,"lower_right"]]),
    core: Object.freeze({"x":-481,"y":-89,"r":147.8,"hr":49.3,"tier":"R1"}),
    fuel: Object.freeze({"x":-129,"y":-59,"r":147.8}),
    hardpoints: Object.freeze({"pol_main_1":[390,-1],"pol_main_2":[-390,-1]})
  })
});
