'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { DashboardLayout } from '../components/DashboardLayout';
import { Card } from '../components/Card';
import BlurText from '../components/reactbits/BlurText/BlurText';
import CountUp from '../components/reactbits/CountUp/CountUp';
import StatusMark from '../components/reactbits/StatusMark/StatusMark';
import styles from './page.module.css';
import {
  TrendingUp,
  TrendingDown,
  Percent,
  PiggyBank,
  Sparkles
} from 'lucide-react';

interface AnalyticsData {
  totalBalance: number;
  totalInflow: number;
  totalOutflow: number;
  netSavings: number;
  savingsRate: number;
  categoryBreakdown: { category: string; amount: number; percentage: number }[];
}

export default function AnalyticsPage() {
  const { token, privacyMode, refreshTrigger } = useAuth();
  const [data, setData] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    if (token) {
      fetch('/api/analytics/summary', {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then(async (res) => {
          if (res.ok) {
            const json = await res.json();
            setData(json);
          }
        })
        .catch(console.error);
    }
  }, [token, refreshTrigger]);

  const categoryColors: Record<string, string> = {
    SALARY: '#ffffff',
    TRANSFER: '#d4d4d4',
    GROCERIES: '#a3a3a3',
    UTILITIES: '#737373',
    GENERAL: '#525252',
    LOAN_DISBURSEMENT: '#e5e5e5',
    LOAN_REPAYMENT: '#404040',
  };

  // Simulated 5-month Cashflow comparison
  const monthlyFlow = [
    { month: 'Jul', in: 3200, out: 1400 },
    { month: 'Aug', in: 4100, out: 2100 },
    { month: 'Sep', in: 3800, out: 1800 },
    { month: 'Oct', in: 4500, out: 2200 },
    { month: 'Nov', in: data?.totalInflow ?? 0, out: data?.totalOutflow ?? 0 },
  ];

  const maxVal = Math.max(...monthlyFlow.map(m => Math.max(m.in, m.out)), 5000);

  return (
    <DashboardLayout>
      <div className={styles.header}>
        <h1 className={styles.title}>
          <BlurText text="Financial Intelligence" animateBy="words" trigger="load" effect="focus" delay={55} />
        </h1>
        <p className={styles.subtitle}>Real-time capital velocity, monthly cash flow vectors, and automated expense attribution.</p>
      </div>

      {/* KPI Cards Row */}
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabel}>Net Savings Rate</span>
            <div className={styles.kpiIconWrapper} style={{ backgroundColor: '#141414', color: '#ffffff', border: '1px solid rgba(255,255,255,0.14)' }}>
              <Percent size={16} />
            </div>
          </div>
          <div className={styles.kpiValue} style={{ color: '#ffffff' }}>
            {data ? <CountUp to={data.savingsRate} decimals={1} suffix="%" duration={1.1} /> : '—'}
          </div>
          <span className={styles.kpiFooter}>High efficiency tier</span>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabel}>Total Inflow</span>
            <div className={styles.kpiIconWrapper} style={{ backgroundColor: '#141414', color: '#ffffff', border: '1px solid rgba(255,255,255,0.14)' }}>
              <TrendingUp size={16} />
            </div>
          </div>
          <div className={styles.kpiValue} style={{ color: '#ffffff' }}>
            {privacyMode ? '••••••' : <CountUp to={data?.totalInflow || 0} prefix="$" decimals={2} separator="," duration={1.1} />}
          </div>
          <span className={styles.kpiFooter}>Deposits & Transfers In</span>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabel}>Total Outflow</span>
            <div className={styles.kpiIconWrapper} style={{ backgroundColor: '#141414', color: '#a3a3a3', border: '1px solid rgba(255,255,255,0.14)' }}>
              <TrendingDown size={16} />
            </div>
          </div>
          <div className={styles.kpiValue} style={{ color: '#a3a3a3' }}>
            {privacyMode ? '••••••' : <CountUp to={data?.totalOutflow || 0} prefix="$" decimals={2} separator="," duration={1.1} />}
          </div>
          <span className={styles.kpiFooter}>Debits & Transfers Out</span>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabel}>Net Retention</span>
            <div className={styles.kpiIconWrapper} style={{ backgroundColor: '#141414', color: '#ffffff', border: '1px solid rgba(255,255,255,0.14)' }}>
              <PiggyBank size={16} />
            </div>
          </div>
          <div className={styles.kpiValue} style={{ color: '#e5e5e5' }}>
            {privacyMode ? '••••••' : <CountUp to={data?.netSavings || 0} prefix="$" decimals={2} separator="," duration={1.1} />}
          </div>
          <span className={styles.kpiFooter}>Positive capital growth</span>
        </div>
      </div>

      {/* Main Charts & Analytics Grid */}
      <div className={styles.mainGrid}>
        {/* Left: Cashflow History Visualizer */}
        <Card className={styles.chartCard}>
          <h2 className={styles.chartTitle}>Monthly Cashflow Performance</h2>
          <p className={styles.chartSubtitle}>Inflow vs Outflow trend across recent billing cycles</p>

          <div className={styles.chartContainer}>
            {monthlyFlow.map((flow) => {
              const inHeight = Math.max(12, Math.round((flow.in / maxVal) * 150));
              const outHeight = Math.max(12, Math.round((flow.out / maxVal) * 150));
              return (
                <div key={flow.month} className={styles.chartCol}>
                  <div className={styles.barsGroup}>
                    <div
                      className={styles.barInflow}
                      style={{ height: `${inHeight}px` }}
                      title={`Inflow: $${flow.in}`}
                    />
                    <div
                      className={styles.barOutflow}
                      style={{ height: `${outHeight}px` }}
                      title={`Outflow: $${flow.out}`}
                    />
                  </div>
                  <span className={styles.colLabel}>{flow.month}</span>
                </div>
              );
            })}
          </div>

          <div className={styles.chartLegend}>
            <div>
              <span className={styles.legendDot} style={{ backgroundColor: '#ffffff' }} />
              <span>Capital Inflow</span>
            </div>
            <div>
              <span className={styles.legendDot} style={{ backgroundColor: '#525252' }} />
              <span>Capital Outflow</span>
            </div>
          </div>
        </Card>

        {/* Right: Category Distribution */}
        <Card className={styles.chartCard}>
          <h2 className={styles.chartTitle}>Expenditure by Category</h2>
          <p className={styles.chartSubtitle}>Categorized outflow metrics</p>

          {data?.categoryBreakdown && data.categoryBreakdown.length > 0 ? (
            <div className={styles.categoryList}>
              {data.categoryBreakdown.map((item) => (
                <div key={item.category} className={styles.catRow}>
                  <div className={styles.catHeader}>
                    <span style={{ color: '#ffffff', fontWeight: 500 }}>{item.category}</span>
                    <span style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 600 }}>
                      {privacyMode ? '••••' : `$${item.amount.toFixed(2)} (${item.percentage}%)`}
                    </span>
                  </div>
                  <div className={styles.catBarBg}>
                    <div
                      className={styles.catBarFill}
                      style={{
                        width: `${item.percentage}%`,
                        backgroundColor: categoryColors[item.category] || '#d4d4d4'
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: '#737373' }}>
              <Sparkles size={24} style={{ color: '#ffffff', marginBottom: '0.5rem' }} />
              <p>Execute transactions to automatically populate live spending categories.</p>
            </div>
          )}
        </Card>
      </div>

      {/* Financial Health Score Banner */}
      <div className={styles.scoreCard}>
        <div className={styles.scoreLeft}>
          <div className={styles.scoreCircle}>
            96
          </div>
          <div className={styles.scoreDetails}>
            <h3>Exceptional Capital Discipline</h3>
            <p>
              Your outflow-to-inflow ratio qualifies your profile for lowest tier credit APR and instant loan approvals.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.5rem 0.85rem',
            borderRadius: '10px',
            backgroundColor: '#141414',
            border: '1px solid rgba(255,255,255,0.14)',
            fontSize: '0.8rem',
            color: '#ffffff'
          }}>
            <StatusMark status="done" doneColor="#ffffff" size={14} />
            <span>Top 2% Saver</span>
          </div>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.5rem 0.85rem',
            borderRadius: '10px',
            backgroundColor: '#141414',
            border: '1px solid rgba(255,255,255,0.14)',
            fontSize: '0.8rem',
            color: '#e5e5e5'
          }}>
            <StatusMark status="done" doneColor="#ffffff" size={14} />
            <span>Zero Debt Default Risk</span>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
