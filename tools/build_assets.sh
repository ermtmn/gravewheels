set -e
Z=/home/claude/dl/jra/quaternius-zombie-apocalypse/3D/post-apocalypse
K="/home/claude/dl/jra/kenney-car-kit/3D/vehicles-racing/Models/GLB format"
P="/home/claude/dl/jra/kenney-pirate-kit/3D/pirate/Models/GLB format"
N=/home/claude/dl/jra/quaternius-stylized-nature/3D/nature
O=/home/claude/game3d/assets
opt(){ npx gltf-transform optimize "$1" "$O/$2.glb" --compress meshopt --texture-compress webp --texture-size ${3:-512} --simplify false --join false --flatten false --instance false --palette false >/dev/null 2>&1 || echo "FAIL $2"; }
for v in Pickup Pickup_Armored Sports Sports_Armored Truck Truck_Armored; do opt "$Z/Vehicles/glTF/Vehicle_$v.gltf" "car_$v" & done; wait
for z in Basic Chubby Ribcage Arm; do opt "$Z/Characters/glTF/Zombie_$z.gltf" "zombie_$z" & done; wait
for e in Barrel Container_Green Container_Red PlasticBarrier TrafficBarrier_1 TrafficCone_1 WaterTower StreetLights Wheels_Stack Pallet Blood_1 Blood_2 Blood_3 Chest_Special TownSign Pipes CinderBlock; do opt "$Z/Environment/glTF/$e.gltf" "env_$e" & done; wait
for w in Spear WoodenBat_Saw Axe; do opt "$Z/Weapons/glTF/$w.gltf" "wpn_$w" & done; wait
for d in debris-bumper debris-door debris-tire debris-plate-a debris-spoiler-a debris-drivetrain; do opt "$K/$d.glb" "deb_$d" & done; wait
for p in palm-detailed-straight palm-detailed-bend palm-bend rocks-a rocks-b rocks-c rocks-sand-a rocks-sand-b structure-platform-dock ship-wreck boat-row-large tower-watch structure-fence; do opt "$P/$p.glb" "isl_$p" & done; wait
for n in DeadTree_1 DeadTree_2 DeadTree_3 Bush_Common Rock_Medium_1 Rock_Medium_2 Rock_Medium_3 Grass_Common_Tall; do opt "$N/$n.gltf" "nat_$n" 1024 & done; wait
