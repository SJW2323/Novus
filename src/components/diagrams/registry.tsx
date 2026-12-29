"use client";

import type { ComponentType } from "react";
import { AnimalCellDiagram, PlantCellDiagram } from "@/components/diagrams/cells";
import { CellMembraneDiagram, DnaDiagram, EnzymeDiagram } from "@/components/diagrams/molecules";
import {
  ChloroplastDiagram,
  HeartDiagram,
  MitochondrionDiagram,
  MitosisStageDiagram,
  SynapseDiagram,
} from "@/components/diagrams/organelles";

// Maps each catalog id (src/lib/diagrams/catalog.ts) to its drawing.
export const DIAGRAM_COMPONENTS: Record<string, ComponentType<{ highlight: string[]; stage?: string }>> = {
  "animal-cell": AnimalCellDiagram,
  "plant-cell": PlantCellDiagram,
  "cell-membrane": CellMembraneDiagram,
  enzyme: EnzymeDiagram,
  dna: DnaDiagram,
  heart: HeartDiagram,
  chloroplast: ChloroplastDiagram,
  mitochondrion: MitochondrionDiagram,
  synapse: SynapseDiagram,
  mitosis: MitosisStageDiagram,
};
