import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProductSummaryCard } from "./ProductSummaryCard";
import { useAppStore } from "../../store";
import { getProAnalysis } from "../../services/proAnalysisService";
import { getDominantAction } from "../../services/productActions";

vi.mock("../../store", () => ({
  useAppStore: vi.fn(),
}));

vi.mock("../../i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("../../services/proAnalysisService", () => ({
  getProAnalysis: vi.fn(),
}));

vi.mock("../../services/productActions", () => ({
  getDominantAction: vi.fn(),
}));

const mockUseAppStore = vi.mocked(useAppStore);
const mockGetProAnalysis = vi.mocked(getProAnalysis);
const mockGetDominantAction = vi.mocked(getDominantAction);

describe("ProductSummaryCard", () => {
  beforeEach(() => {
    mockGetDominantAction.mockReturnValue({
      axis: "anti_aging",
      labelRu: "Анти-эйдж",
      strength: 2,
      weight: 2.4,
      contributors: ["Adenosine"],
    });

    mockGetProAnalysis.mockReturnValue({
      activeCoverage: {
        recognizedActives: 4,
        evidenceBackedActives: 3,
        workingRangeActives: 0,
        supportiveActives: 2,
        weakSignals: 2,
        coverageScore: 60,
        coverageLabel: "moderate",
        gaps: ["Нет активов с убедительным сигналом рабочего диапазона."],
        summary: "В формуле есть заметные активные сигналы, но уверенно подтвержденных рабочих доз пока не видно.",
      },
      suitability: {
        bestFor: ["Антивозрастной уход", "Упругость и мелкие морщины"],
        avoidIf: ["Ожидание яркого результата при ограниченно подтвержденных концентрациях"],
      },
      activeProfiles: [],
    } as any);

    mockUseAppStore.mockReturnValue({
      profile: { language: "ru" },
      currentAnalysis: {
        productType: "serum",
        warnings: [],
        overallScore: 8,
        productProfile: {
          archetypeLabelRu: "Активная сыворотка",
          oneLiner: "Сыворотка с пептидным фокусом",
          actions: [{ axis: "anti_aging", labelRu: "Анти-эйдж", strength: 2 }],
          flags: [],
          bestFor: ["Увлажнение", "Восстановление барьера"],
          avoidIf: ["Ожидание яркого результата при следовых пептидах"],
        },
        structuredReport: {
          findings: [
            { icon: "💡", note: "При чувствительной коже протестируйте на небольшом участке" },
            { icon: "⚠️", note: "При чувствительной коже вводите по одному активу в неделю" },
          ],
        },
      },
    } as any);
  });

  it("uses evidence-core suitability as the primary source for pros and cons", () => {
    render(<ProductSummaryCard />);

    expect(screen.getByText("Антивозрастной уход")).toBeTruthy();
    expect(screen.getByText("Упругость и мелкие морщины")).toBeTruthy();
    expect(screen.getByText("Ожидание яркого результата при ограниченно подтвержденных концентрациях")).toBeTruthy();

    expect(screen.queryByText("При чувствительной коже протестируйте на небольшом участке")).toBeNull();
    expect(screen.queryByText("При чувствительной коже вводите по одному активу в неделю")).toBeNull();
    expect(screen.queryByText("Увлажнение")).toBeNull();
    expect(screen.queryByText("Восстановление барьера")).toBeNull();
    expect(screen.queryByText("Ожидание яркого результата при следовых пептидах")).toBeNull();
    // Ф2: строки вынесены в i18n; мок возвращает сам ключ.
    expect(screen.getByText("result.weakTraceActives")).toBeTruthy();
  });

  it("shows tri-state pregnancy label from structured analysis and treats missing field as unknown", () => {
    mockUseAppStore.mockReturnValueOnce({
      profile: { language: "ru" },
      currentAnalysis: {
        productType: "serum",
        warnings: [],
        overallScore: 8,
        pregnancySafety: undefined,
        productProfile: {
          archetypeLabelRu: "Активная сыворотка",
          oneLiner: "Сыворотка с пептидным фокусом",
          actions: [{ axis: "anti_aging", labelRu: "Анти-эйдж", strength: 2 }],
          flags: [{ code: "PREGNANCY", labelRu: "legacy", tone: "warning" }],
          bestFor: [],
          avoidIf: [],
        },
        structuredReport: { findings: [] },
      },
    } as any);

    render(<ProductSummaryCard />);

    // Ф2/Ф3в: единая терминология беременности через i18n-ключи.
    expect(screen.getByText("analysis.pregnancyLabel")).toBeTruthy();
    expect(screen.getByText("analysis.pregnancyValueNoData")).toBeTruthy();
    expect(screen.queryByText("analysis.pregnancyValueNo")).toBeNull();
  });
});
