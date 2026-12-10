import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import TelemetryForm from '../components/TelemetryForm';
import RULForecastCard from '../components/RULForecastCard';
import FleetOverviewPanel from '../components/FleetOverviewPanel';
import GuidePage from '../pages/GuidePage';

vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getHealth: vi.fn().mockResolvedValue({ status: 'healthy', database: 'connected', model_loaded: true, model_version: 'v18' }),
    getModelInfo: vi.fn().mockResolvedValue({ version: 'v18', decision_threshold: 0.2849, metrics: { roc_auc: 0.9336, brier_score: 0.0263 } }),
  };
});

const BASE_TELEMETRY = {
  temperature: 82.5,
  rpm: 1950,
  pressure: 26.0,
  vibration: 0.42,
  operating_hours: 1500,
};

describe('TelemetryForm', () => {
  it('renders telemetry controls, switches runtime, and submits payload', () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn((e) => e.preventDefault());
    const onRuntimeChange = vi.fn();

    render(
      <TelemetryForm
        formData={BASE_TELEMETRY}
        onChange={onChange}
        onSubmit={onSubmit}
        loading={false}
        runtime="xgboost"
        onRuntimeChange={onRuntimeChange}
      />,
    );

    expect(screen.getByText('Telemetry Studio')).toBeInTheDocument();
    expect(screen.getByText('EVALUATE TELEMETRY')).toBeInTheDocument();

    fireEvent.click(screen.getByText('ONNX Edge (C++)'));
    expect(onRuntimeChange).toHaveBeenCalledWith('onnx');

    fireEvent.click(screen.getByRole('button', { name: /EVALUATE TELEMETRY/i }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('disables submission and shows progress state while loading', () => {
    render(
      <TelemetryForm
        formData={BASE_TELEMETRY}
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        loading={true}
      />,
    );

    const submitBtn = screen.getByRole('button', { name: /EVALUATING SENSOR RISK/i });
    expect(submitBtn).toBeDisabled();
  });
});

describe('RULForecastCard', () => {
  it('renders empty state when no RUL forecast has been computed yet', () => {
    render(<RULForecastCard rulData={null} loading={false} />);
    expect(screen.getByText('RUL Degradation Forecast')).toBeInTheDocument();
    expect(screen.getByText(/Run telemetry inference to calculate equipment remaining useful life/i)).toBeInTheDocument();
  });

  it('renders cycles, hours, asset DB tag, and triggers recalculation', () => {
    const onRefresh = vi.fn();
    render(
      <RULForecastCard
        rulData={{ estimated_rul_cycles: 42, estimated_rul_hours: 21.0, confidence: 0.91 }}
        loading={false}
        onRefresh={onRefresh}
        rulSourceMeta={{ hasHistory: true, assetId: 'CNC-MILL-01', points: 18 }}
      />,
    );

    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('(21.0 hours)')).toBeInTheDocument();
    expect(screen.getByText('[CNC-MILL-01 · DB History: 18 pts]')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Recalculate/i }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});

describe('FleetOverviewPanel', () => {
  it('renders empty message when no tracked assets exist', () => {
    render(<FleetOverviewPanel fleet={{ assets: [], total_assets: 0, critical_assets: 0 }} />);
    expect(screen.getByText(/No tracked assets yet/i)).toBeInTheDocument();
  });

  it('renders assets, toggles selection, and invokes simulation/refresh actions', () => {
    const onSelectAsset = vi.fn();
    const onRefresh = vi.fn();
    const onSimulateStream = vi.fn();

    render(
      <FleetOverviewPanel
        fleet={{
          total_assets: 2,
          critical_assets: 1,
          assets: [
            {
              asset_id: 'CNC-MILL-01',
              latest_failure_risk: 'HIGH',
              latest_probability: 0.87,
              prediction_count: 14,
            },
            {
              asset_id: 'LATHE-02',
              latest_failure_risk: 'LOW',
              latest_probability: 0.08,
              prediction_count: 9,
            },
          ],
        }}
        selectedAsset="CNC-MILL-01"
        onSelectAsset={onSelectAsset}
        onRefresh={onRefresh}
        onSimulateStream={onSimulateStream}
      />,
    );

    expect(screen.getByText('[2 assets · 1 critical]')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show All Assets' }));
    expect(onSelectAsset).toHaveBeenCalledWith(null);

    fireEvent.click(screen.getByRole('button', { name: /Simulate Live Fleet/i }));
    expect(onSimulateStream).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Sync Fleet/i }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});

describe('GuidePage', () => {
  it('renders transparent overview, switches honesty and model weakness tabs, and navigates cleanly', async () => {
    const onBack = vi.fn();
    const onNavigateAuth = vi.fn();

    render(<GuidePage onBack={onBack} onNavigateAuth={onNavigateAuth} />);

    expect(screen.getByText('What PMS Actually Is — Without Hype')).toBeInTheDocument();
    expect(screen.getByText(/UCI AI4I 2020/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Real vs\. Simulated/i }));
    expect(screen.getByText('Built & Verified in Code Today')).toBeInTheDocument();
    expect(screen.getByText('Simulated or Integration-Scoped')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Model Honesty & Limits/i }));
    expect(screen.getByText('0.9336')).toBeInTheDocument();
    expect(screen.getByText('Tool Wear Failure')).toBeInTheDocument();
    expect(screen.getByText('DATA-STARVED')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /How a Request Flows/i }));
    fireEvent.click(screen.getByText('Multi-Runtime Inference Router'));
    expect(screen.getByText('STAGE 03 DETAILS')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Live Probe & Code Map/i }));
    expect(await screen.findByText(/decision_threshold: 0\.2849/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Home/i }));
    expect(onBack).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));
    expect(onNavigateAuth).toHaveBeenCalledTimes(1);
  });
});
