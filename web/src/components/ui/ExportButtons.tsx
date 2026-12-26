"use client";

import React from "react";
import { Download, FileText } from "lucide-react";
import { Button } from "./Button";

export interface ExportButtonsProps {
  onCSV?: () => void;
}

export function ExportButtons({ onCSV }: ExportButtonsProps) {
  return (
    <div className="inline-flex items-center gap-2">
      {onCSV ? (
        <Button variant="secondary" onClick={onCSV}>
          <Download className="h-3.5 w-3.5" />
          Export
        </Button>
      ) : null}
    </div>
  );
}
