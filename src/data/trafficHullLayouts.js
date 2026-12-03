// src/data/trafficHullLayouts.js
//
// PLIK GENEROWANY — node scripts/kadluby-ruchu-3d.mjs (nie edytuj ręcznie).
// Kadłuby ruchu v2 z modeli 3D (src/data/trafficHullModels.js), j. gry w układzie modeli (X dziób, Y = −y sprite'a, Z w górę):
//   uklad   [skala, dx, dy] — punkt pliku gry (x, y, z) → (skala · x + dx, skala · y + dy, skala · z)
//   sprite  maska fizyki kadłuba = rzut ułożonego modelu z góry (płótno TRAFFIC_HULLS.png); empty — bez ładunku
//   main    dysze MAIN [x, y, d] w px sprite'a od środka płótna (y w dół) — TRAFFIC_HULLS.main
//   axes    wyloty dysz MAIN [x, y, z, r] (mainNozzleAxes.js), bridge — środek mostka modelu [x, y, z] (raport eksportu)
export const TRAFFIC_HULL_LAYOUTS = Object.freeze({
  inter_station_shuttle: Object.freeze({
    file: 'prom-tn', uklad: Object.freeze([1, 0, 0]),
    sprite: new URL('../../assets/ships/ruch/inter_station_shuttle.png', import.meta.url).href, empty: new URL('../../assets/ships/ruch/inter_station_shuttle_empty.png', import.meta.url).href,
    main: Object.freeze([[-470.8,-141.6,71.8],[-470.8,129.8,71.8]]),
    axes: Object.freeze([[-31.8,9.6,0,2.4],[-31.8,-8.8,0,2.4]]),
    bridge: Object.freeze([18.6,0.4,2.9])
  }),
  crew_shuttle: Object.freeze({
    file: 'prom-tn', uklad: Object.freeze([1, 0, 0]),
    sprite: new URL('../../assets/ships/ruch/inter_station_shuttle.png', import.meta.url).href, empty: new URL('../../assets/ships/ruch/inter_station_shuttle_empty.png', import.meta.url).href,
    main: Object.freeze([[-470.8,-141.6,71.8],[-470.8,129.8,71.8]]),
    axes: Object.freeze([[-31.8,9.6,0,2.4],[-31.8,-8.8,0,2.4]]),
    bridge: Object.freeze([18.6,0.4,2.9])
  }),
  container_ship: Object.freeze({
    file: 'frachtowiec-tn-s', uklad: Object.freeze([0.471174, 2.691, 0.012]),
    sprite: new URL('../../assets/ships/ruch/container_ship.png', import.meta.url).href, empty: new URL('../../assets/ships/ruch/container_ship_empty.png', import.meta.url).href,
    main: Object.freeze([[-842,-64.7,75.2],[-842,64.6,75.2],[-842,-53.3,75.2],[-842,53.2,75.2]]),
    axes: Object.freeze([[-148.1,11.4,9.2,6.6],[-148.1,-11.4,9.2,6.6],[-148.1,9.4,-9.2,6.6],[-148.1,-9.4,-9.2,6.6]]),
    bridge: Object.freeze([90.3,0,38.6])
  }),
  crew_liner: Object.freeze({
    file: 'frachtowiec-tn-s', uklad: Object.freeze([0.471174, 2.691, 0.012]),
    sprite: new URL('../../assets/ships/ruch/container_ship.png', import.meta.url).href, empty: new URL('../../assets/ships/ruch/container_ship_empty.png', import.meta.url).href,
    main: Object.freeze([[-842,-64.7,75.2],[-842,64.6,75.2],[-842,-53.3,75.2],[-842,53.2,75.2]]),
    axes: Object.freeze([[-148.1,11.4,9.2,6.6],[-148.1,-11.4,9.2,6.6],[-148.1,9.4,-9.2,6.6],[-148.1,-9.4,-9.2,6.6]]),
    bridge: Object.freeze([90.3,0,38.6])
  }),
  long_haul_freighter: Object.freeze({
    file: 'frachtowiec-tn-m', uklad: Object.freeze([0.556632, 2.186, 0]),
    sprite: new URL('../../assets/ships/ruch/long_haul_freighter.png', import.meta.url).href, empty: new URL('../../assets/ships/ruch/long_haul_freighter_empty.png', import.meta.url).href,
    main: Object.freeze([[-834,-43.5,51.3],[-834,43.5,51.3],[-834,-36.9,51.3],[-834,36.9,51.3]]),
    axes: Object.freeze([[-253.9,13.2,10.9,7.8],[-253.9,-13.2,10.9,7.8],[-253.9,11.2,-10.9,7.8],[-253.9,-11.2,-10.9,7.8]]),
    bridge: Object.freeze([183.6,0,45.6])
  }),
  colony_liner: Object.freeze({
    file: 'frachtowiec-tn-m', uklad: Object.freeze([0.556632, 2.186, 0]),
    sprite: new URL('../../assets/ships/ruch/long_haul_freighter.png', import.meta.url).href, empty: new URL('../../assets/ships/ruch/long_haul_freighter_empty.png', import.meta.url).href,
    main: Object.freeze([[-834,-43.5,51.3],[-834,43.5,51.3],[-834,-36.9,51.3],[-834,36.9,51.3]]),
    axes: Object.freeze([[-253.9,13.2,10.9,7.8],[-253.9,-13.2,10.9,7.8],[-253.9,11.2,-10.9,7.8],[-253.9,-11.2,-10.9,7.8]]),
    bridge: Object.freeze([183.6,0,45.6])
  }),
  heavy_freighter: Object.freeze({
    file: 'frachtowiec-tn-l', uklad: Object.freeze([1.8954, 14.496, 0]),
    sprite: new URL('../../assets/ships/ruch/heavy_freighter.png', import.meta.url).href, empty: new URL('../../assets/ships/ruch/heavy_freighter_empty.png', import.meta.url).href,
    main: Object.freeze([[-845,-83.2,52.5],[-845,0,52.5],[-845,83.2,52.5],[-845,-81.2,52.5],[-845,0,52.5],[-845,81.2,52.5]]),
    axes: Object.freeze([[-857.4,84.4,37,26.6],[-857.4,0,37,26.6],[-857.4,-84.4,37,26.6],[-857.4,82.4,-37,26.6],[-857.4,0,-37,26.6],[-857.4,-82.4,-37,26.6]]),
    bridge: Object.freeze([632.4,0,155.4])
  }),
  tanker: Object.freeze({
    file: 'frachtowiec-tn-l', uklad: Object.freeze([0.556741, 2.486, 0]),
    sprite: new URL('../../assets/ships/ruch/tanker.png', import.meta.url).href,
    main: Object.freeze([[-836,-84,51.5],[-836,0,51.5],[-836,84,51.5],[-836,-77.5,51.5],[-836,0,51.5],[-836,77.5,51.5]]),
    axes: Object.freeze([[-253.6,25.5,10.9,7.8],[-253.6,0,10.9,7.8],[-253.6,-25.5,10.9,7.8],[-253.6,23.5,-10.9,7.8],[-253.6,0,-10.9,7.8],[-253.6,-23.5,-10.9,7.8]]),
    bridge: Object.freeze([184,0,45.7])
  }),
  heavy_harvester: Object.freeze({
    file: 'frachtowiec-tn-l', uklad: Object.freeze([0.37819, 0.872, 0]),
    sprite: new URL('../../assets/ships/ruch/heavy_harvester.png', import.meta.url).href,
    main: Object.freeze([[-853,-86.9,52.3],[-853,0,52.3],[-853,86.9,52.3],[-853,-77.1,52.3],[-853,0,52.3],[-853,77.1,52.3]]),
    axes: Object.freeze([[-173.1,17.6,7.4,5.3],[-173.1,0,7.4,5.3],[-173.1,-17.6,7.4,5.3],[-173.1,15.6,-7.4,5.3],[-173.1,0,-7.4,5.3],[-173.1,-15.6,-7.4,5.3]]),
    bridge: Object.freeze([124.2,0,31])
  }),
  belter: Object.freeze({
    file: 'prom-tn', uklad: Object.freeze([1.89999, -2.495, -0.688]),
    sprite: new URL('../../assets/ships/ruch/belter.png', import.meta.url).href,
    main: Object.freeze([[-621,-172.6,90.9],[-621,171.2,90.9]]),
    axes: Object.freeze([[-63,17.5,0,4.6],[-63,-17.4,0,4.6]]),
    bridge: Object.freeze([32.9,0.1,5.5])
  }),
  surveyor: Object.freeze({
    file: 'prom-tn', uklad: Object.freeze([2.58241, -0.005, -0.935]),
    sprite: new URL('../../assets/ships/ruch/surveyor.png', import.meta.url).href,
    main: Object.freeze([[-760,-219.9,115.8],[-760,218.1,115.8]]),
    axes: Object.freeze([[-82.3,23.8,0,6.3],[-82.3,-23.6,0,6.3]]),
    bridge: Object.freeze([48.1,0.1,7.5])
  }),
  refinery_tender: Object.freeze({
    file: 'frachtowiec-tn-l', uklad: Object.freeze([0.479974, 5.948, 0]),
    sprite: new URL('../../assets/ships/ruch/refinery_tender.png', import.meta.url).href,
    main: Object.freeze([[-794,-81.7,49.8],[-794,0,49.8],[-794,81.7,49.8],[-794,-74.4,49.8],[-794,0,49.8],[-794,74.4,49.8]]),
    axes: Object.freeze([[-214.8,22.1,9.4,6.7],[-214.8,0,9.4,6.7],[-214.8,-22.1,9.4,6.7],[-214.8,20.1,-9.4,6.7],[-214.8,0,-9.4,6.7],[-214.8,-20.1,-9.4,6.7]]),
    bridge: Object.freeze([162.4,0,39.4])
  }),
  salvage_hauler: Object.freeze({
    file: 'frachtowiec-tn-l', uklad: Object.freeze([0.433454, 1.224, 0]),
    sprite: new URL('../../assets/ships/ruch/salvage_hauler.png', import.meta.url).href,
    main: Object.freeze([[-837,-84.8,51.4],[-837,0,51.4],[-837,84.8,51.4],[-837,-76.3,51.4],[-837,0,51.4],[-837,76.3,51.4]]),
    axes: Object.freeze([[-198.2,20.1,8.5,6.1],[-198.2,0,8.5,6.1],[-198.2,-20.1,8.5,6.1],[-198.2,18.1,-8.5,6.1],[-198.2,0,-8.5,6.1],[-198.2,-18.1,-8.5,6.1]]),
    bridge: Object.freeze([142.5,0,35.5])
  }),
  work_zlomiarz: Object.freeze({
    file: 'frachtowiec-tn-l', uklad: Object.freeze([0.450941, 1.398, 0]),
    sprite: new URL('../../assets/ships/ruch/work_zlomiarz.png', import.meta.url).href,
    main: Object.freeze([[-858,-86.8,52.7],[-858,0,52.7],[-858,86.8,52.7],[-858,-78.5,52.7],[-858,0,52.7],[-858,78.5,52.7]]),
    axes: Object.freeze([[-206,20.8,8.8,6.3],[-206,0,8.8,6.3],[-206,-20.8,8.8,6.3],[-206,18.8,-8.8,6.3],[-206,0,-8.8,6.3],[-206,-18.8,-8.8,6.3]]),
    bridge: Object.freeze([148.4,0,37])
  }),
  work_paszcza: Object.freeze({
    file: 'frachtowiec-tn-l', uklad: Object.freeze([0.846695, 2.625, 0]),
    sprite: new URL('../../assets/ships/ruch/work_paszcza.png', import.meta.url).href,
    main: Object.freeze([[-860,-85,52.9],[-860,0,52.9],[-860,85,52.9],[-860,-80.6,52.9],[-860,0,52.9],[-860,80.6,52.9]]),
    axes: Object.freeze([[-386.9,38.3,16.5,11.9],[-386.9,0,16.5,11.9],[-386.9,-38.3,16.5,11.9],[-386.9,36.3,-16.5,11.9],[-386.9,0,-16.5,11.9],[-386.9,-36.3,-16.5,11.9]]),
    bridge: Object.freeze([278.6,0,69.4])
  }),
  work_mlyn: Object.freeze({
    file: 'prom-tn', uklad: Object.freeze([6.74148, 0.691, -2.44]),
    sprite: new URL('../../assets/ships/ruch/work_mlyn.png', import.meta.url).href,
    main: Object.freeze([[-859,-249.4,131.4],[-859,247.4,131.4]]),
    axes: Object.freeze([[-214,62.1,0,16.4],[-214,-61.6,0,16.4]]),
    bridge: Object.freeze([126.4,0.3,19.5])
  }),
  work_rafineria: Object.freeze({
    file: 'frachtowiec-tn-l', uklad: Object.freeze([0.671909, 2.083, 0]),
    sprite: new URL('../../assets/ships/ruch/work_rafineria.png', import.meta.url).href,
    main: Object.freeze([[-859,-85.5,52.8],[-859,0,52.8],[-859,85.5,52.8],[-859,-79.9,52.8],[-859,0,52.8],[-859,79.9,52.8]]),
    axes: Object.freeze([[-307,30.6,13.1,9.4],[-307,0,13.1,9.4],[-307,-30.6,13.1,9.4],[-307,28.6,-13.1,9.4],[-307,0,-13.1,9.4],[-307,-28.6,-13.1,9.4]]),
    bridge: Object.freeze([221.1,0,55.1])
  }),
  work_rampowiec: Object.freeze({
    file: 'prom-tn', uklad: Object.freeze([17.5143, 1.155, -6.339]),
    sprite: new URL('../../assets/ships/ruch/work_rampowiec.png', import.meta.url).href,
    main: Object.freeze([[-864,-250.6,132],[-864,248.5,132]]),
    axes: Object.freeze([[-556.7,161.4,0,42.5],[-556.7,-160.1,0,42.5]]),
    bridge: Object.freeze([327.6,0.7,50.6])
  }),
  work_dzwig: Object.freeze({
    file: 'prom-tn', uklad: Object.freeze([8.7547, 0.417, -3.169]),
    sprite: new URL('../../assets/ships/ruch/work_dzwig.png', import.meta.url).href,
    main: Object.freeze([[-862,-249.8,131.6],[-862,247.8,131.6]]),
    axes: Object.freeze([[-278.4,80.7,0,21.3],[-278.4,-80,0,21.3]]),
    bridge: Object.freeze([163.6,0.3,25.3])
  }),
  construction_tug: Object.freeze({
    file: 'prom-tn', uklad: Object.freeze([2.88023, 0.415, -1.043]),
    sprite: new URL('../../assets/ships/ruch/construction_tug.png', import.meta.url).href,
    main: Object.freeze([[-750,-218.1,114.9],[-750,216.3,114.9]]),
    axes: Object.freeze([[-91.3,26.5,0,7],[-91.3,-26.3,0,7]]),
    bridge: Object.freeze([54.1,0.1,8.3])
  }),
  service_tug: Object.freeze({
    file: 'frachtowiec-tn-l', uklad: Object.freeze([5.24395, 40.116, 0]),
    sprite: new URL('../../assets/ships/ruch/service_tug.png', import.meta.url).href,
    main: Object.freeze([[-845,-82.5,52.5],[-845,0,52.5],[-845,82.5,52.5],[-845,-81.8,52.5],[-845,0,52.5],[-845,81.8,52.5]]),
    axes: Object.freeze([[-2372.1,231.7,102.3,73.6],[-2372.1,0,102.3,73.6],[-2372.1,-231.7,102.3,73.6],[-2372.1,229.7,-102.3,73.6],[-2372.1,0,-102.3,73.6],[-2372.1,-229.7,-102.3,73.6]]),
    bridge: Object.freeze([1749.6,0,430])
  }),
  repair_drone: Object.freeze({
    file: 'prom-tn', uklad: Object.freeze([1.45773, 0.149, -0.528]),
    sprite: new URL('../../assets/ships/ruch/repair_drone.png', import.meta.url).href,
    main: Object.freeze([[-740.5,-215,113.2],[-740.5,213.2,113.2]]),
    axes: Object.freeze([[-46.3,13.4,0,3.5],[-46.3,-13.3,0,3.5]]),
    bridge: Object.freeze([27.3,0.1,4.2])
  }),
  distress_beacon_ship: Object.freeze({
    file: 'prom-tn', uklad: Object.freeze([2.50571, 0.797, -0.907]),
    sprite: new URL('../../assets/ships/ruch/distress_beacon_ship.png', import.meta.url).href,
    main: Object.freeze([[-584,-170.7,89.9],[-584,169.3,89.9]]),
    axes: Object.freeze([[-79,23.1,0,6.1],[-79,-22.9,0,6.1]]),
    bridge: Object.freeze([47.5,0.1,7.2])
  }),
  rescue_ship: Object.freeze({
    file: 'prom-tn', uklad: Object.freeze([3.40483, 0.349, -1.232]),
    sprite: new URL('../../assets/ships/ruch/rescue_ship.png', import.meta.url).href,
    main: Object.freeze([[-799,-232,122.2],[-799,230.1,122.2]]),
    axes: Object.freeze([[-108.1,31.4,0,8.3],[-108.1,-31.1,0,8.3]]),
    bridge: Object.freeze([63.8,0.1,9.8])
  }),
  pirate_raider: Object.freeze({
    file: 'fregata-tn', uklad: Object.freeze([1.7015, -4.011, 9.018]),
    sprite: new URL('../../assets/ships/ruch/pirate_raider.png', import.meta.url).href,
    main: Object.freeze([[-794,-132.1,111.1],[-794,21,111.1]]),
    axes: Object.freeze([[-128.9,21.4,0,9],[-128.9,-3.4,0,9]]),
    bridge: Object.freeze([-92.8,9,29.8])
  }),
  smuggler: Object.freeze({
    file: 'fregata-tn', uklad: Object.freeze([1.18898, -3.529, 6.302]),
    sprite: new URL('../../assets/ships/ruch/smuggler.png', import.meta.url).href,
    main: Object.freeze([[-745.7,-123,103.5],[-745.7,19.5,103.5]]),
    axes: Object.freeze([[-90.8,15,0,6.3],[-90.8,-2.4,0,6.3]]),
    bridge: Object.freeze([-65.6,6.3,20.8])
  }),
  bounty_hunter: Object.freeze({
    file: 'fregata-tn', uklad: Object.freeze([1.65167, -3.521, 8.754]),
    sprite: new URL('../../assets/ships/ruch/bounty_hunter.png', import.meta.url).href,
    main: Object.freeze([[-838.3,-139.8,117.6],[-838.3,22.2,117.6]]),
    axes: Object.freeze([[-124.8,20.8,0,8.8],[-124.8,-3.3,0,8.8]]),
    bridge: Object.freeze([-89.7,8.8,28.9])
  }),
  police_cutter: Object.freeze({
    file: 'fregata-tn', uklad: Object.freeze([1.03766, -2.295, 5.5]),
    sprite: new URL('../../assets/ships/ruch/police_cutter.png', import.meta.url).href,
    main: Object.freeze([[-773.3,-128.9,108.4],[-773.3,20.4,108.4]]),
    axes: Object.freeze([[-78.5,13.1,0,5.5],[-78.5,-2.1,0,5.5]]),
    bridge: Object.freeze([-56.5,5.5,18.2])
  })
});
