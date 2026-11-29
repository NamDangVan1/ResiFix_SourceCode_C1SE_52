import { prisma } from '../db';

async function checkAreas() {
  try {
    const areas = await prisma.buildingArea.findMany();
    console.log('BuildingArea records count in Neon:', areas.length);
    console.log(JSON.stringify(areas, null, 2));
  } catch (err: any) {
    console.log('Error querying BuildingArea in Neon:', err.message);
  } finally {
    await prisma.$disconnect();
  }
}

checkAreas();
