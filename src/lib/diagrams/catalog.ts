// The hand-built diagrams the tutor can put on the whiteboard, and the parts
// of each one it can highlight while it explains. This file is plain data
// (no React) so the server can describe the options to Claude and check
// Claude's choice against them, and the browser can draw them.

export interface DiagramPart {
  id: string;
  label: string;
}

export interface DiagramSpec {
  id: string;
  title: string;
  // Tells Claude when this diagram is the right one to show.
  useFor: string;
  parts: DiagramPart[];
  // Named stages a diagram can step through (mitosis only, for now).
  stages?: string[];
}

export const DIAGRAMS: DiagramSpec[] = [
  {
    id: "animal-cell",
    title: "Animal cell",
    useFor: "eukaryotic animal cell structure and organelle functions",
    parts: [
      { id: "cell-membrane", label: "Cell-surface membrane" },
      { id: "nucleus", label: "Nucleus" },
      { id: "nucleolus", label: "Nucleolus" },
      { id: "mitochondrion", label: "Mitochondrion" },
      { id: "rough-er", label: "Rough endoplasmic reticulum" },
      { id: "smooth-er", label: "Smooth endoplasmic reticulum" },
      { id: "golgi", label: "Golgi apparatus" },
      { id: "ribosomes", label: "Ribosomes" },
      { id: "lysosome", label: "Lysosome" },
      { id: "cytoplasm", label: "Cytoplasm" },
    ],
  },
  {
    id: "plant-cell",
    title: "Plant cell",
    useFor: "plant cell structure, how plant and animal cells differ, chloroplasts, cell wall, vacuole",
    parts: [
      { id: "cell-wall", label: "Cellulose cell wall" },
      { id: "cell-membrane", label: "Cell-surface membrane" },
      { id: "vacuole", label: "Vacuole" },
      { id: "tonoplast", label: "Tonoplast" },
      { id: "nucleus", label: "Nucleus" },
      { id: "chloroplast", label: "Chloroplast" },
      { id: "mitochondrion", label: "Mitochondrion" },
      { id: "plasmodesmata", label: "Plasmodesmata" },
    ],
  },
  {
    id: "cell-membrane",
    title: "Cell membrane (fluid mosaic)",
    useFor: "fluid mosaic model, membrane structure, diffusion, facilitated diffusion, active transport, osmosis, cell recognition",
    parts: [
      { id: "phospholipid-bilayer", label: "Phospholipid bilayer" },
      { id: "hydrophilic-head", label: "Hydrophilic phosphate head" },
      { id: "hydrophobic-tail", label: "Hydrophobic fatty acid tails" },
      { id: "channel-protein", label: "Channel protein" },
      { id: "carrier-protein", label: "Carrier protein" },
      { id: "glycoprotein", label: "Glycoprotein" },
      { id: "glycolipid", label: "Glycolipid" },
      { id: "cholesterol", label: "Cholesterol" },
    ],
  },
  {
    id: "enzyme",
    title: "Enzyme action (induced fit)",
    useFor: "how enzymes work, active site, enzyme-substrate complex, induced fit, lock and key, denaturing, inhibitors",
    parts: [
      { id: "enzyme", label: "Enzyme" },
      { id: "active-site", label: "Active site" },
      { id: "substrate", label: "Substrate" },
      { id: "es-complex", label: "Enzyme-substrate complex" },
      { id: "products", label: "Products" },
    ],
  },
  {
    id: "dna",
    title: "DNA structure",
    useFor: "DNA structure, nucleotides, complementary base pairing, hydrogen bonds, antiparallel strands, DNA replication basics",
    parts: [
      { id: "backbone", label: "Sugar-phosphate backbone" },
      { id: "deoxyribose", label: "Deoxyribose" },
      { id: "phosphate", label: "Phosphate group" },
      { id: "bases", label: "Organic bases" },
      { id: "base-pair", label: "Complementary base pair" },
      { id: "hydrogen-bonds", label: "Hydrogen bonds" },
      { id: "nucleotide", label: "Nucleotide" },
      { id: "antiparallel", label: "Antiparallel strands (5′ to 3′)" },
    ],
  },
  {
    id: "heart",
    title: "The heart",
    useFor: "heart structure, cardiac cycle, double circulation, valves, blood flow through the heart",
    parts: [
      { id: "right-atrium", label: "Right atrium" },
      { id: "right-ventricle", label: "Right ventricle" },
      { id: "left-atrium", label: "Left atrium" },
      { id: "left-ventricle", label: "Left ventricle" },
      { id: "septum", label: "Septum" },
      { id: "vena-cava", label: "Vena cava" },
      { id: "pulmonary-artery", label: "Pulmonary artery" },
      { id: "pulmonary-vein", label: "Pulmonary vein" },
      { id: "aorta", label: "Aorta" },
      { id: "atrioventricular-valves", label: "Atrioventricular valves" },
      { id: "semilunar-valves", label: "Semilunar valves" },
    ],
  },
  {
    id: "chloroplast",
    title: "Chloroplast",
    useFor: "chloroplast structure and where the stages of photosynthesis happen",
    parts: [
      { id: "envelope", label: "Double membrane (envelope)" },
      { id: "granum", label: "Granum (stack of thylakoids)" },
      { id: "thylakoid", label: "Thylakoid membrane" },
      { id: "lamella", label: "Intergranal lamella" },
      { id: "stroma", label: "Stroma" },
      { id: "starch-grain", label: "Starch grain" },
    ],
  },
  {
    id: "mitochondrion",
    title: "Mitochondrion",
    useFor: "mitochondrion structure and where the stages of aerobic respiration happen",
    parts: [
      { id: "outer-membrane", label: "Outer membrane" },
      { id: "inner-membrane", label: "Inner membrane" },
      { id: "cristae", label: "Cristae" },
      { id: "matrix", label: "Matrix" },
      { id: "intermembrane-space", label: "Intermembrane space" },
    ],
  },
  {
    id: "synapse",
    title: "Cholinergic synapse",
    useFor: "synapses, synaptic transmission, neurotransmitters, acetylcholine, summation, how drugs affect synapses",
    parts: [
      { id: "presynaptic-neurone", label: "Presynaptic neurone" },
      { id: "calcium-channels", label: "Calcium ion channels" },
      { id: "vesicles", label: "Vesicles of acetylcholine" },
      { id: "mitochondria", label: "Mitochondria" },
      { id: "synaptic-cleft", label: "Synaptic cleft" },
      { id: "receptors", label: "Receptor proteins" },
      { id: "sodium-channels", label: "Sodium ion channels" },
      { id: "postsynaptic-neurone", label: "Postsynaptic neurone" },
    ],
  },
  {
    id: "mitosis",
    title: "Mitosis",
    useFor: "the stages of mitosis and the cell cycle",
    parts: [],
    stages: ["interphase", "prophase", "metaphase", "anaphase", "telophase"],
  },
];

export const DIAGRAMS_BY_ID = new Map(DIAGRAMS.map((d) => [d.id, d]));

// ---------------------------------------------------------------------------
// What the whiteboard can show
// ---------------------------------------------------------------------------

export interface FlowStep {
  label: string;
  detail?: string;
}

export type WhiteboardVisual =
  // One of the hand-built diagrams above, with the parts being talked about lit up.
  | { kind: "diagram"; id: string; highlight: string[]; stage?: string }
  // A process in order, e.g. the stages of protein synthesis.
  | { kind: "flow"; title?: string; steps: FlowStep[]; active?: number }
  // A process that loops back to the start, e.g. the Calvin cycle.
  | { kind: "cycle"; title?: string; centre?: string; steps: FlowStep[]; active?: number }
  // Two things side by side, e.g. mitosis vs meiosis.
  | { kind: "compare"; columns: [string, string]; rows: { aspect: string; a: string; b: string }[] }
  // A word or symbol equation, e.g. aerobic respiration.
  | { kind: "equation"; reactants: string[]; products: string[]; over?: string; note?: string };

export interface WhiteboardSlide {
  heading: string;
  keywords: string[];
  visual: WhiteboardVisual | null;
}
