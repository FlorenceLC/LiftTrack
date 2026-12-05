// Bibliothèque de base : [nom, muscle, matériel]. Les exercices créés par l'utilisateur sont stockés dans le fichier chiffré.
const MUSCLES = { pecs: 'Pectoraux', dos: 'Dos', epaules: 'Épaules', biceps: 'Biceps', triceps: 'Triceps', jambes: 'Jambes', fessiers: 'Fessiers', abdos: 'Abdominaux', cardio: 'Cardio / Full body' };
const EQUIP = { barre: 'Barre', halteres: 'Haltères', machine: 'Machine', poulie: 'Poulie', pdc: 'Poids du corps', kettlebell: 'Kettlebell', traction: 'Barre de traction', elastique: 'Élastique', rameur: 'Rameur', velo: 'Vélo', assault: 'Assault bike', corde: 'Corde à sauter', course: 'Course', piscine: 'Piscine', box: 'Box', ballon: 'Médecine ball' };
const KINDS = { '': 'Musculation / autre', run: 'Course à pied', swim: 'Natation' };
const RUN_TYPES = { fondamentale: 'Course fondamentale', classique: 'Course classique', fractionne: 'Fractionné', tapis: 'Tapis de course' };
const SWIM_STROKES = { crawl: 'Crawl', brasse: 'Brasse', dos: 'Dos crawlé', papillon: 'Papillon', quatre: '4 nages' };
const BASE_EX = [
  ['Développé couché', 'pecs', 'barre'], ['Développé incliné haltères', 'pecs', 'halteres'], ['Développé militaire', 'epaules', 'barre'], ['Pompes', 'pecs', 'pdc'], ['Dips', 'triceps', 'pdc'], ['Écartés poulie', 'pecs', 'poulie'],
  ['Tractions', 'dos', 'traction'], ['Tractions lestées', 'dos', 'traction'], ['Rowing barre', 'dos', 'barre'], ['Tirage vertical', 'dos', 'poulie'], ['Tirage horizontal', 'dos', 'poulie'], ['Soulevé de terre', 'dos', 'barre'], ['Tirage élastique', 'dos', 'elastique'],
  ['Élévations latérales', 'epaules', 'halteres'], ['Oiseau', 'epaules', 'halteres'], ['Curl barre', 'biceps', 'barre'], ['Curl haltères', 'biceps', 'halteres'], ['Extension triceps poulie', 'triceps', 'poulie'],
  ['Squat', 'jambes', 'barre'], ['Front squat', 'jambes', 'barre'], ['Presse à cuisses', 'jambes', 'machine'], ['Fentes', 'jambes', 'halteres'], ['Leg curl', 'jambes', 'machine'], ['Leg extension', 'jambes', 'machine'], ['Mollets debout', 'jambes', 'machine'], ['Air squat', 'jambes', 'pdc'],
  ['Hip thrust', 'fessiers', 'barre'], ['Soulevé de terre roumain', 'fessiers', 'barre'], ['Kettlebell swing', 'fessiers', 'kettlebell'], ['Thruster', 'jambes', 'barre'], ['Wall ball', 'jambes', 'ballon'], ['Box jump', 'jambes', 'box'],
  ['Gainage', 'abdos', 'pdc'], ['Relevé de jambes suspendu', 'abdos', 'traction'], ['Relevé de jambes au sol', 'abdos', 'pdc'], ['Crunch', 'abdos', 'pdc'], ['Toes to bar', 'abdos', 'traction'], ['Mountain climbers', 'abdos', 'pdc'],
  ['Burpees', 'cardio', 'pdc'], ['Course', 'cardio', 'course', 'run'], ['Natation', 'cardio', 'piscine', 'swim'], ['Vélo', 'cardio', 'velo'], ['Rameur', 'cardio', 'rameur'], ['Assault bike', 'cardio', 'assault'], ['Corde à sauter', 'cardio', 'corde'], ['Double unders', 'cardio', 'corde'],
  ['Mobilité épaules', 'epaules', 'pdc'], ['Mobilité hanches', 'fessiers', 'pdc'],
].map(([name, muscle, equip, kind]) => ({ id: 'b_' + name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '_'), name, muscle, equip, kind, builtin: true }));
