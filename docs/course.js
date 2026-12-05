const rachelle = {
  owner: "Rachelle",
  title: "Microbiology II",
  courseLabel: "BSC 311",
  heroLabel: "BSC 311 · University of Alabama",
  heroSubtitle: "Final exam practice · Lectures 23–32",
  image: "cyanobacteria.webp",
  imageAlt: "Filamentous cyanobacteria under fluorescence microscopy",
  imageCaption: "Lecture 25 · Cyanobacteria",
  sourceUnit: "slide",
  libraryTitle: "Lecture slides",
  libraryDescription: "Open a lecture PDF or practice its questions.",
  deckLink: "Open slides",
  notes: {23: "The file is labeled 23. Its title slide reads “Lecture 22.”"},
  storageKey: "rachelle.bsc311.v1.",
  apiPath: "/api/",
  lectures: {
    23: [
      "Antimicrobial resistance",
      "Public health, antibiotic discovery, and phage therapy",
    ],
    24: [
      "Metal respiration",
      "Electron acceptors and electron transfer in Shewanella",
    ],
    25: [
      "Oxygenic phototrophs",
      "Cyanobacteria, photosynthesis, and cell differentiation",
    ],
    26: [
      "Anoxygenic phototrophs",
      "Purple bacteria, green bacteria, and heliobacteria",
    ],
    27: ["Sulfur reduction", "Dissimilative sulfate and sulfur reducers"],
    28: ["Sulfide oxidation", "Sulfur oxidizers and microbial partnerships"],
    29: [
      "The nitrogen cycle",
      "Nitrogen transformations and the microbes behind them",
    ],
    30: [
      "Predators and chemotrophs",
      "Bacterial predation, iron oxidation, and methylotrophy",
    ],
    31: ["Bacterial form", "Spiral, budding, stalked, and sheathed bacteria"],
    32: [
      "Bacterial phylogeny",
      "Proteobacteria, Firmicutes, Tenericutes, and Actinobacteria",
    ],
  },
};

export const course = document.documentElement.dataset.guide === "laurel"
  ? (await import("./laurel/course.js")).default
  : rachelle;
