import React, { useEffect, useMemo, useRef, useState } from 'react';
import apiBase from '../apiBase';
import html2canvas from 'html2canvas';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Snackbar,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
  Tooltip,
} from '@mui/material';
import AssessmentRoundedIcon from '@mui/icons-material/AssessmentRounded';
import CalendarTodayRoundedIcon from '@mui/icons-material/CalendarTodayRounded';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';

function getTodayString() {
  return new Date().toISOString().split('T')[0];
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function shiftDate(dateString, days) {
  const date = new Date(`${dateString}T12:00:00`);
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
}

function formatDate(dateStr) {
  if (!dateStr) return '';

  const date = new Date(dateStr);
  const day = date.getDate();
  const suffix =
    day % 10 === 1 && day !== 11 ? 'st' :
    day % 10 === 2 && day !== 12 ? 'nd' :
    day % 10 === 3 && day !== 13 ? 'rd' : 'th';

  const month = date.toLocaleString('en-US', { month: 'short' });
  return `${day}${suffix} ${month}, ${date.getFullYear()}`;
}

function ReportsPanel() {
  const [view, setView] = useState('agent');
  const [agents, setAgents] = useState([]);
  const [selectedAgentId, setSelectedAgentId] = useState('all');
  const [selectedDate, setSelectedDate] = useState(getTodayString());
  const [agentReport, setAgentReport] = useState([]);
  const [itemSummary, setItemSummary] = useState([]);
  const [itemDetails, setItemDetails] = useState([]);
  const [riceTypes, setRiceTypes] = useState([]);
  const [selectedRiceId, setSelectedRiceId] = useState('all');
  const [riceReportName, setRiceReportName] = useState('All Rice');
  const [riceDetailRows, setRiceDetailRows] = useState([]);
  const [dailyReport, setDailyReport] = useState([]);
  const [dailyApiTotals, setDailyApiTotals] = useState(null);
  const [dailySearchText, setDailySearchText] = useState('');
  const [checkReport, setCheckReport] = useState([]);
  const [loading, setLoading] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  const getAuthHeaders = () => {
    const token = localStorage.getItem('jwtToken');
    return {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const loadAgents = async () => {
    try {
      const response = await fetch(`${apiBase}/api/agents`, { headers: getAuthHeaders() });
      const data = await response.json();
      setAgents(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Failed to load agents for reports', error);
    }
  };

  const loadAgentReport = async (agentId = selectedAgentId) => {
    setLoading(true);
    try {
      const response = await fetch(`${apiBase}/api/reports/agent-summary/${agentId}`, { headers: getAuthHeaders() });
      const data = await response.json();
      setAgentReport(Array.isArray(data.details) ? data.details : []);
    } catch (error) {
      setSnackbar({ open: true, message: 'Unable to load agent report.', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const loadItemReport = async (agentId = selectedAgentId) => {
    setLoading(true);
    try {
      const response = await fetch(`${apiBase}/api/reports/item-summary/${agentId}`, { headers: getAuthHeaders() });
      const data = await response.json();
      const summaryRows = Array.isArray(data.summary) ? data.summary : [];
      setItemSummary(
        summaryRows.sort((a, b) => Number(b.Quintals || 0) - Number(a.Quintals || 0))
      );
      setItemDetails(Array.isArray(data.details) ? data.details : []);
    } catch (error) {
      setSnackbar({ open: true, message: 'Unable to load item summary.', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const loadRiceSummaryReport = async (riceId = selectedRiceId) => {
    setLoading(true);
    try {
      const response = await fetch(`${apiBase}/api/rice-report/${encodeURIComponent(riceId)}`, { headers: getAuthHeaders() });
      const data = await response.json();
      setRiceTypes(Array.isArray(data.items) ? data.items : []);
      setRiceReportName(data.riceName || 'All Rice');
      setRiceDetailRows(Array.isArray(data.details) ? data.details : []);
    } catch (error) {
      setSnackbar({ open: true, message: 'Unable to load rice summary.', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const loadDailyReport = async (date = selectedDate) => {
    setLoading(true);
    try {
      const response = await fetch(`${apiBase}/api/reports/daily-report/${date}`, { headers: getAuthHeaders() });
      const data = await response.json();
      setDailyReport(Array.isArray(data.orders) ? data.orders : []);
      setDailyApiTotals(data.totals && typeof data.totals === 'object' ? data.totals : null);
    } catch (error) {
      setSnackbar({ open: true, message: 'Unable to load daily report.', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const changeSelectedDate = (days) => {
    setSelectedDate((currentDate) => shiftDate(currentDate, days));
  };

  const loadCheckReport = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${apiBase}/api/reports/check-report/`, { headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load check report');
      setCheckReport(Array.isArray(data.data) ? data.data : []);
    } catch (error) {
      setSnackbar({ open: true, message: 'Unable to load check report.', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAgents();
  }, []);

  useEffect(() => {
    if (view === 'agent') {
      loadAgentReport(selectedAgentId);
    }
  }, [view, selectedAgentId]);

  useEffect(() => {
    if (view === 'allAgents') {
      const reportAgentId = selectedAgentId === 'all' ? 'all' : selectedAgentId;
      loadAgentReport(reportAgentId);
    }
  }, [view, selectedAgentId]);

  useEffect(() => {
    if (view === 'items') {
      loadItemReport(selectedAgentId);
    }
  }, [view, selectedAgentId]);

  useEffect(() => {
    if (view === 'riceSummary') {
      loadRiceSummaryReport(selectedRiceId);
    }
  }, [view, selectedRiceId]);

  useEffect(() => {
    if (view === 'daily') {
      loadDailyReport(selectedDate);
    }
  }, [view, selectedDate]);

  useEffect(() => {
    if (view === 'check') {
      loadCheckReport();
    }
  }, [view]);

  const agentItemSummaryRows = useMemo(() => {
    const map = new Map();
    agentReport.forEach((row) => {
      const item = row.ItemName || '—';
      const current = map.get(item) || { item, quintals: 0 };
      current.quintals += Number(row.Quintals || 0);
      map.set(item, current);
    });

    return Array.from(map.values()).sort((a, b) => b.quintals - a.quintals);
  }, [agentReport]);

  const agentItemGrandTotal = useMemo(() => {
    return agentItemSummaryRows.reduce(
      (totals, row) => ({
        quintals: totals.quintals + Number(row.quintals || 0),
      }),
      { quintals: 0 }
    );
  }, [agentItemSummaryRows]);

  const agentBrandSummaryRows = useMemo(() => {
    const grouped = new Map();

    agentReport.forEach((row) => {
      const item = row.ItemName || '—';
      const brand = row.Brand || '—';
      const kgs = Number(row.Kgs || 0);
      const key = `${item}::${brand}::${kgs}`;

      if (!grouped.has(key)) {
        grouped.set(key, {
          item,
          brand,
          brandOdr: Number(row.BrandOdr ?? Number.MAX_SAFE_INTEGER),
          kgs,
          bags: 0,
          quintals: 0,
        });
      }

      const entry = grouped.get(key);
      entry.bags += Number(row.Bags || 0);
      entry.quintals += Number(row.Quintals || 0);
    });

    const itemGroups = new Map();
    grouped.forEach((entry) => {
      if (!itemGroups.has(entry.item)) {
        itemGroups.set(entry.item, []);
      }
      itemGroups.get(entry.item).push(entry);
    });

    return Array.from(itemGroups.entries())
      .map(([item, values]) => ({
        item,
        values,
        itemTotalQuintals: values.reduce((sum, entry) => sum + Number(entry.quintals || 0), 0),
      }))
      .sort((firstItem, secondItem) => secondItem.itemTotalQuintals - firstItem.itemTotalQuintals)
      .flatMap(({ item, values, itemTotalQuintals }) => {
        const brandGroups = new Map();

        values.forEach((entry) => {
          if (!brandGroups.has(entry.brand)) {
            brandGroups.set(entry.brand, []);
          }
          brandGroups.get(entry.brand).push(entry);
        });

        const sortedBrandGroups = Array.from(brandGroups.entries())
          .sort(([, firstRows], [, secondRows]) => firstRows[0].brandOdr - secondRows[0].brandOdr)
          .map(([brand, rows]) => ({
            brand,
            rows: rows.sort((firstRow, secondRow) => firstRow.kgs - secondRow.kgs),
          }));
        const itemRowSpan = sortedBrandGroups.reduce((sum, group) => sum + group.rows.length, 0);
        let itemRowIndex = 0;

        return sortedBrandGroups.flatMap((group) =>
          group.rows.map((entry, index) => {
            const row = {
              item,
              itemTotalQuintals,
              showItem: itemRowIndex === 0,
              itemRowSpan,
              showBrand: index === 0,
              brandRowSpan: group.rows.length,
              brand: group.brand,
              bags: entry.bags,
              kgs: entry.kgs,
              quintals: entry.quintals,
            };
            itemRowIndex += 1;
            return row;
          })
        );
      });
  }, [agentReport]);

  const agentBrandGrandTotal = useMemo(() => {
    return agentBrandSummaryRows.reduce(
      (totals, row) => ({
        bags: totals.bags + Number(row.bags || 0),
        kgs: totals.kgs + Number(row.kgs || 0),
        quintals: totals.quintals + Number(row.quintals || 0),
      }),
      { bags: 0, kgs: 0, quintals: 0 }
    );
  }, [agentBrandSummaryRows]);

  const handlePrintAgentSummary = () => {
    const printWindow = window.open('', '_blank', 'width=1200,height=900');
    if (!printWindow) {
      window.print();
      return;
    }

    const currentAgentName = agents.find((agent) => String(agent.AgentId) === String(selectedAgentId))?.AgentName || 'All Agents';

    const itemRows = agentItemSummaryRows.length
      ? agentItemSummaryRows
          .map(
            (row) => `
              <tr>
                <td>${row.item || '—'}</td>
                <td style="text-align:right;">${formatNumber(row.quintals)}</td>
              </tr>
            `
          )
          .join('') + `
              <tr style="font-weight:700; background:#f6f6f6;">
                <td>Grand Total</td>
                <td style="text-align:right;">${formatNumber(agentItemGrandTotal.quintals)}</td>
              </tr>
            `
      : `
          <tr>
            <td colspan="2" style="text-align:center; padding: 18px;">No agent activity for the selected filter.</td>
          </tr>
        `;

    const brandRows = agentBrandSummaryRows.length
      ? agentBrandSummaryRows
          .map(
            (row) => `
              <tr>
                ${row.showItem ? `<td rowspan="${row.itemRowSpan}" style="vertical-align:top; font-weight:700;">${row.item || '—'} (${formatNumber(row.itemTotalQuintals)} qtls)</td>` : ''}
                <td>${row.brand || '—'}</td>
                <td style="text-align:right;">${formatNumber(row.kgs)}</td>
                <td style="text-align:right;">${row.bags || 0}</td>
                <td style="text-align:right;">${formatNumber(row.quintals)}</td>
              </tr>
            `
          )
          .join('') + `
              <tr style="font-weight:700; background:#f6f6f6;">
                <td colspan="2">Grand Total</td>
                <td style="text-align:right;">${formatNumber(agentBrandGrandTotal.kgs)}</td>
                <td style="text-align:right;">${agentBrandGrandTotal.bags}</td>
                <td style="text-align:right;">${formatNumber(agentBrandGrandTotal.quintals)}</td>
              </tr>
            `
      : `
          <tr>
            <td colspan="5" style="text-align:center; padding: 18px;">No Brand-wise Summary available.</td>
          </tr>
        `;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Orders Summary</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              margin: 28px;
              color: #111;
            }
            h2, h3 {
              margin: 0 0 10px 0;
            }
            .summary-title {
              margin-bottom: 18px;
            }
            .item-summary {
              page-break-after: always;
            }
            .item-summary-table {
              width: 35%;
              font-size: 15px;
            }
            .brand-summary {
              page-break-before: always;
              page-break-inside: avoid;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin: 0 0 26px 0;
              page-break-inside: avoid;
            }
            th, td {
              border: 1px solid #333;
              padding: 7px 9px;
              text-align: left;
              vertical-align: top;
            }
            th {
              background: #f3f3f3;
              font-weight: 700;
            }
            .muted {
              color: #444;
            }
          </style>
        </head>
        <body>
          <div class="summary-title">
            <h2>${currentAgentName} Orders Summary</h2>
          </div>
          <section class="item-summary">
            <table class="item-summary-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th style="text-align:right;">Quintals</th>
                </tr>
              </thead>
              <tbody>
                ${itemRows}
              </tbody>
            </table>
          </section>

          <section class="brand-summary">
            <h3>Brand-wise Summary</h3>
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Brand</th>
                  <th style="text-align:right;">Kgs</th>
                  <th style="text-align:right;">Total Bags</th>
                  <th style="text-align:right;">Quintals</th>
                </tr>
              </thead>
              <tbody>
                ${brandRows}
              </tbody>
            </table>
          </section>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 300);
  };

  const handleShareAgentSummaryWhatsApp = () => {
    const phoneNumber = '919866959496';
    const currentAgentName = agents.find((agent) => String(agent.AgentId) === String(selectedAgentId))?.AgentName || 'All Agents';

    const itemSummaryText = agentItemSummaryRows.length
      ? agentItemSummaryRows
          .map((row) => `${row.item || '—'}: ${formatNumber(row.quintals)} Qtl`)
          .join('\n') + `\nGrand Total: ${formatNumber(agentItemGrandTotal.quintals)} Qtl`
      : 'No item summary available.';

    const brandSummaryText = agentBrandSummaryRows.length
      ? agentBrandSummaryRows
          .map((row) => `${row.item || '—'} / ${row.brand || '—'} = Kgs ${formatNumber(row.kgs)} | Bags ${row.bags || 0} | Qtl ${formatNumber(row.quintals)}`)
          .join('\n') + `\nGrand Total: Kgs ${formatNumber(agentBrandGrandTotal.kgs)} | Bags ${agentBrandGrandTotal.bags} | Qtl ${formatNumber(agentBrandGrandTotal.quintals)}`
      : 'No Brand-wise Summary available.';

    const message = [
      'Orders Summary',
      `Agent: ${currentAgentName}`,
      '',
      'Item Summary',
      itemSummaryText,
      '',
      'Brand-wise Summary',
      brandSummaryText,
    ].join('\n');

    const whatsappUrl = `https://wa.me/${phoneNumber}?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
  };

  const brandSummaryTableRef = useRef(null);

  const handleCaptureBrandSummary = async () => {
    if (!brandSummaryTableRef.current) return;

    try {
      const canvas = await html2canvas(brandSummaryTableRef.current, {
        backgroundColor: '#ffffff',
        scale: 2,
        useCORS: true,
      });

      const link = document.createElement('a');
      link.download = 'brand-wise-breakdown.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (error) {
      console.error('Failed to capture brand breakdown table', error);
      setSnackbar({ open: true, message: 'Unable to capture the brand-wise table.', severity: 'error' });
    }
  };

  const allAgentSections = useMemo(() => {
    const grouped = new Map();

    agentReport.forEach((row) => {
      const agentId = row.AgentId ?? row.AgentName ?? 'unknown';
      const key = String(agentId);
      if (!grouped.has(key)) {
        grouped.set(key, {
          agentId: key,
          agentName: row.AgentName || 'Unknown Agent',
          rows: [],
        });
      }
      grouped.get(key).rows.push(row);
    });

    return Array.from(grouped.values())
      .map(({ agentId, agentName, rows }) => {
        const orders = new Map();
        let grandTotalQuintals = 0;
        let grandTotalAmount = 0;

        rows.forEach((row) => {
          const orderId = String(row.OrderId);
          if (!orders.has(orderId)) {
            orders.set(orderId, {
              orderId: row.OrderId,
              date: row.Date,
              rows: [],
              quintals: 0,
              amount: 0,
            });
          }

          const order = orders.get(orderId);
          order.rows.push(row);
          order.quintals += Number(row.Quintals || 0);
          order.amount += Number(row.Amount || 0);
          grandTotalQuintals += Number(row.Quintals || 0);
          grandTotalAmount += Number(row.Amount || 0);
        });

        return {
          agentId,
          agentName,
          orders: Array.from(orders.values()).sort((a, b) => {
            const dateDifference = Date.parse(a.date) - Date.parse(b.date);
            if (Number.isFinite(dateDifference) && dateDifference !== 0) return dateDifference;
            if (a.date !== b.date) return String(a.date || '').localeCompare(String(b.date || ''));
            return String(a.orderId).localeCompare(String(b.orderId), undefined, { numeric: true });
          }),
          grandTotalQuintals,
          grandTotalAmount,
        };
      })
      .sort((a, b) => a.agentName.localeCompare(b.agentName) || a.agentId.localeCompare(b.agentId));
  }, [agentReport]);

  const selectedAgentName = useMemo(() => {
    if (selectedAgentId === 'all') return 'All agents';
    return agents.find((agent) => String(agent.AgentId) === String(selectedAgentId))?.AgentName || 'Selected agent';
  }, [agents, selectedAgentId]);

  const riceGrandTotals = useMemo(() => {
    return riceDetailRows.reduce(
      (totals, row) => ({
        bags: totals.bags + Number(row.Bags || 0),
        kgs: totals.kgs + Number(row.Kgs || 0),
        quintals: totals.quintals + Number(row.Quintals || 0),
        amount: totals.amount + Number(row.Amount || 0),
      }),
      { bags: 0, kgs: 0, quintals: 0, amount: 0 }
    );
  }, [riceDetailRows]);

  const riceBrandSummaryRows = useMemo(() => {
    const grouped = new Map();

    riceDetailRows.forEach((row) => {
      const itemName = row.ItemName || '—';
      const brand = row.Brand || '—';
      const kgsValue = Number(row.Kgs || 0);
      const key = `${itemName}::${brand}::${kgsValue}`;

      if (!grouped.has(key)) {
        grouped.set(key, {
          itemName,
          brand,
          kgs: kgsValue,
          bags: 0,
          quintals: 0,
        });
      }

      const entry = grouped.get(key);
      entry.bags += Number(row.Bags || 0);
      entry.quintals += Number(row.Quintals || 0);
    });

    return Array.from(grouped.values()).sort((a, b) => a.itemName.localeCompare(b.itemName) || a.brand.localeCompare(b.brand) || Number(a.kgs) - Number(b.kgs));
  }, [riceDetailRows]);

  const riceBrandGrandTotal = useMemo(() => {
    return riceBrandSummaryRows.reduce(
      (totals, row) => ({
        bags: totals.bags + Number(row.bags || 0),
        kgs: totals.kgs + Number(row.kgs || 0),
        quintals: totals.quintals + Number(row.quintals || 0),
      }),
      { bags: 0, kgs: 0, quintals: 0 }
    );
  }, [riceBrandSummaryRows]);

  const dailyFilteredReport = useMemo(() => {
    const searchTerms = dailySearchText.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    if (searchTerms.length === 0) return dailyReport;

    return dailyReport.filter((row) => {
      const searchableText = `${row.VehicleNumber || ''} ${row.ShopName || ''} ${row.AgentName || ''}`.toLocaleLowerCase();
      return searchTerms.every((term) => searchableText.includes(term));
    });
  }, [dailyReport, dailySearchText]);

  const dailyTotals = useMemo(() => {
    const rowTotals = dailyFilteredReport.reduce(
      (totals, row) => ({
        bags: totals.bags + Number(row.Bags || 0),
        kgs: totals.kgs + Number(row.Kgs || 0),
        quintals: totals.quintals + Number(row.Quintals || 0),
        amount: totals.amount + Number(row.Amount || 0),
      }),
      { bags: 0, kgs: 0, quintals: 0, amount: 0 }
    );

    return {
      ...rowTotals,
      quintals: dailySearchText.trim()
        ? rowTotals.quintals
        : Number(dailyApiTotals?.grandTotal?.Quintals ?? rowTotals.quintals),
      amount: dailySearchText.trim()
        ? rowTotals.amount
        : Number(dailyApiTotals?.grandTotal?.Amount ?? rowTotals.amount),
    };
  }, [dailyApiTotals, dailyFilteredReport, dailySearchText]);

  const groupedDailyRows = useMemo(() => {
    const deliveryMap = new Map();

    dailyFilteredReport.forEach((row) => {
      const deliveryKey = String(row.DeliveryId ?? row.VehicleNumber ?? 'unknown');
      if (!deliveryMap.has(deliveryKey)) {
        deliveryMap.set(deliveryKey, {
          vehicleNumber: row.VehicleNumber || '—',
          quintals: 0,
          amount: 0,
          bagsByKgs: new Map(),
          orderShops: new Map(),
        });
      }

      const deliveryEntry = deliveryMap.get(deliveryKey);
      const quintals = Number(row.Quintals) || 0;
      deliveryEntry.quintals += quintals;
      deliveryEntry.amount += Number(row.Amount) || 0;

      const kgsKey = row.Kgs == null ? '—' : String(row.Kgs);
      if (!deliveryEntry.bagsByKgs.has(kgsKey)) {
        deliveryEntry.bagsByKgs.set(kgsKey, { bags: 0, quintals: 0 });
      }
      const weightSummary = deliveryEntry.bagsByKgs.get(kgsKey);
      weightSummary.bags += Number(row.Bags) || 0;
      weightSummary.quintals += quintals;

      const orderShopKey = `${row.AgentId ?? row.AgentName ?? 'unknown'}|${row.OrderId ?? '0'}|${row.ShopName ?? '—'}|${row.Place ?? '—'}`;

      if (!deliveryEntry.orderShops.has(orderShopKey)) {
        deliveryEntry.orderShops.set(orderShopKey, {
          agentName: row.AgentName || '—',
          orderId: row.OrderId || '—',
          shopName: row.ShopName || '—',
          place: row.Place || '—',
          items: [],
        });
      }

      deliveryEntry.orderShops.get(orderShopKey).items.push(row);
    });

    const flattened = [];
    deliveryMap.forEach((deliveryEntry) => {
      const orderShops = Array.from(deliveryEntry.orderShops.values());
      const totalDeliveryRows = orderShops.reduce((sum, orderShop) => sum + orderShop.items.length, 0);

      orderShops.forEach((orderShop, orderShopIndex) => {
        orderShop.items.forEach((item, itemIndex) => {
          flattened.push({
            vehicleNumber: deliveryEntry.vehicleNumber,
            vehicleQuintals: deliveryEntry.quintals,
            vehicleAmount: deliveryEntry.amount,
            vehicleBagsByKgs: Array.from(deliveryEntry.bagsByKgs.entries()),
            showVehicle: orderShopIndex === 0 && itemIndex === 0,
            vehicleRowSpan: totalDeliveryRows,
            agentName: orderShop.agentName,
            orderId: orderShop.orderId,
            shopName: orderShop.shopName,
            place: orderShop.place,
            showOrderShop: itemIndex === 0,
            orderShopRowSpan: orderShop.items.length,
            itemName: item.ItemName || '—',
            brand: item.Brand || '—',
            bags: item.Bags || 0,
            kgs: item.Kgs || 0,
            quintals: item.Quintals || 0,
            rate: item.Rate || 0,
            amount: item.Amount || 0,
          });
        });
      });
    });

    return flattened;
  }, [dailyFilteredReport]);

  const dailyTypeTotals = useMemo(() => {
    if (Array.isArray(dailyApiTotals?.types)) {
      return dailyApiTotals.types
        .map((type) => ({
          type: type.TypeName || '—',
          totalQuintals: Number(type.Quintals || 0),
          totalAmount: Number(type.Amount || 0),
          items: (Array.isArray(type.items) ? type.items : []).slice().sort((a, b) => Number(b.Amount || 0) - Number(a.Amount || 0)),
        }))
        .sort((a, b) => b.totalAmount - a.totalAmount);
    }

    const map = new Map();

    dailyReport.forEach((row) => {
      const type = row.TypeName || row.Type || '—';
      const current = map.get(type) || { type, totalQuintals: 0, totalAmount: 0, items: [] };
      current.totalQuintals += Number(row.Quintals || 0);
      current.totalAmount += Number(row.Amount || 0);
      map.set(type, current);
    });

    return Array.from(map.values()).sort((a, b) => b.totalAmount - a.totalAmount);
  }, [dailyApiTotals, dailyReport]);

  const dailyTypeGrandTotal = useMemo(() => {
    if (dailyApiTotals?.grandTotal) {
      return {
        quintals: Number(dailyApiTotals.grandTotal.Quintals || 0),
        amount: Number(dailyApiTotals.grandTotal.Amount || 0),
      };
    }

    return dailyTypeTotals.reduce(
      (totals, row) => ({
        quintals: totals.quintals + Number(row.totalQuintals || 0),
        amount: totals.amount + Number(row.totalAmount || 0),
      }),
      { quintals: 0, amount: 0 }
    );
  }, [dailyApiTotals, dailyTypeTotals]);

  const groupedCheckRows = useMemo(() => {
    const groups = new Map();

    checkReport.forEach((row) => {
      const groupKey = `${row.Date || ''}|${row.OrderId || ''}|${row.ShopName || ''}`;
      if (!groups.has(groupKey)) {
        groups.set(groupKey, []);
      }
      groups.get(groupKey).push(row);
    });

    return Array.from(groups.values()).flatMap((rows) => rows.map((row, index) => ({
      ...row,
      showGroup: index === 0,
      groupRowSpan: rows.length,
    })));
  }, [checkReport]);

  const handlePrintAllAgentsReport = () => {
    const printWindow = window.open('', '_blank', 'width=1200,height=900');
    if (!printWindow) {
      window.print();
      return;
    }

    const reportTitle = selectedAgentId === 'all' ? 'All Agents Report' : `${selectedAgentName} Report`;

    const allAgentHtml = allAgentSections.length
      ? allAgentSections
          .map((section) => {
            const rowsHtml = section.orders
              .map((order) => order.rows
                .map((row, index) => `
                  <tr>
                    ${index === 0 ? `
                      <td rowspan="${order.rows.length}" style="vertical-align:top; font-weight:700; background:#f7f7f7;">${row.ShopName || '—'}${row.Place ? `, ${row.Place}` : ''}<br />${row.PhoneNumber || ''}</td>
                      <td rowspan="${order.rows.length}" style="vertical-align:top;">${formatDate(row.Date)}</td>
                      <td rowspan="${order.rows.length}" style="vertical-align:top;">${row.OrderId || '—'}</td>
                      <td rowspan="${order.rows.length}" style="vertical-align:top; text-align:right;">${formatNumber(order.quintals)}</td>
                    ` : ''}
                    <td>${row.ItemName || '—'} - ${row.Brand || '—'}${row.Notes ? `<br /><i>${row.Notes}</i>` : ''}</td>
                    <td style="text-align:right;">${row.Bags || 0}</td>
                    <td style="text-align:right;">${formatNumber(row.Kgs)}</td>
                    <td style="text-align:right;">${formatNumber(row.Quintals)}</td>
                    <td style="text-align:right;">${row.Rate ?? 0} : ${row.Condition || '—'}</td>
                  </tr>
                `)
                .join(''))
              .join('');

            return `
              <div class="agent-section" style="margin-bottom:10px;">
                <h3 style="margin:0 0 8px 0; line-height:1.2;">${section.agentName} - ${formatDate(new Date().toISOString())}</h3>
                <table>
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Date</th>
                      <th>Order ID</th>
                      <th style="text-align:right;">Total Qtls</th>
                      <th>Item - Brand</th>
                      <th style="text-align:right;">Bags</th>
                      <th style="text-align:right;">Kgs</th>
                      <th style="text-align:right;">Qtls</th>
                      <th style="text-align:right;">Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rowsHtml}
                    <tr style="font-weight:700; background:#f6f6f6;">
                      <td colspan="7" style="text-align:right;">Grand Total</td>
                      <td style="text-align:right;">${formatNumber(section.grandTotalQuintals)}</td>
                      <td>&nbsp;</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            `;
          })
          .join('')
      : '<p>No data available for the selected filter.</p>';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${reportTitle}</title>
          <style>
            @page {
              size: landscape;
              margin: 12mm;
            }
            body {
              font-family: Arial, sans-serif;
              margin: 0;
              color: #111;
              font-size: 12pt;
            }
            h2, h3 {
              margin: 0 0 8px 0;
              font-size: 12pt;
              line-height: 1.2;
            }
            .header {
              margin-bottom: 10px;
            }
            .agent-section {
              break-inside: avoid;
              page-break-inside: avoid;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin: 0 0 12px 0;
              page-break-inside: auto;
              font-size: 12pt;
            }
            thead {
              display: table-header-group;
            }
            th, td {
              border: 1px solid #333;
              padding: 7px 9px;
              text-align: left;
              vertical-align: top;
              font-size: 12pt;
            }
            th {
              background: #f3f3f3;
              font-weight: 700;
            }
            .muted { color: #444; }
            @media print {
              .agent-section {
                break-inside: auto;
                page-break-inside: auto;
              }
              tr {
                break-inside: avoid;
                page-break-inside: avoid;
              }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>${reportTitle}</h2>
            <div class="muted">${selectedAgentId === 'all' ? 'Grouped order-wise report for all agents' : `Agent: ${selectedAgentName}`}</div>
          </div>
          ${allAgentHtml}
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 300);
  };

  const handlePrintCheckReport = () => {
    const printWindow = window.open('', '_blank', 'width=1200,height=900');
    if (!printWindow) {
      window.print();
      return;
    }

    const rowsHtml = groupedCheckRows.length
      ? groupedCheckRows.map((row) => `
          <tr>
            ${row.showGroup ? `<td rowspan="${row.groupRowSpan}">${formatDate(row.Date)}</td>` : ''}
            ${row.showGroup ? `<td rowspan="${row.groupRowSpan}">${row.OrderId || '—'}</td>` : ''}
            ${row.showGroup ? `<td rowspan="${row.groupRowSpan}">${row.ShopName || '—'}${row.Place ? `, ${row.Place}` : ''}</td>` : ''}
            <td>${row.ItemName || '—'} - ${row.Brand || '—'}</td>
            <td style="text-align:right;">${row.Bags || 0}</td>
            <td style="text-align:right;">${formatNumber(row.Kgs)}</td>
            <td style="text-align:right;">${formatNumber(row.Quintals)}</td>
            <td style="text-align:right;">${formatNumber(row.Rate)}</td>
          </tr>
        `).join('')
      : '<tr><td colspan="8" style="text-align:center;">No records found.</td></tr>';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Check Report</title>
          <style>
            @page { size: landscape; margin: 12mm; }
            body { font-family: Arial, sans-serif; color: #111; font-size: 16px; }
            h2 { margin: 0 0 10px; font-size: 16px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #333; padding: 5px 7px; text-align: left; }
            th { background: #f3f3f3; font-weight: 700; }
          </style>
        </head>
        <body>
          <h2>Check Report</h2>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Order Id</th>
                <th>Shop</th>
                <th>Item - Brand</th>
                <th style="text-align:right;">Bags</th>
                <th style="text-align:right;">Kgs</th>
                <th style="text-align:right;">Quintals</th>
                <th style="text-align:right;">Rate</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 300);
  };

  const handlePrintRiceSummary = () => {
    const printWindow = window.open('', '_blank', 'width=1200,height=900');
    if (!printWindow) {
      window.print();
      return;
    }

    const riceRows = riceDetailRows.length
      ? riceDetailRows
          .map(
            (row) => `
              <tr>
                <td>${formatDate(row.Date)}</td>
                <td>${row.OrderId || '—'}</td>
                <td>${row.ShopName || '—'}${row.Place ? `, ${row.Place}` : ''}<br />${row.PhoneNumber || ''}</td>
                <td>${row.ItemName || '—'}-${row.Brand || '—'}${row.Notes ? `<br /><i>${row.Notes}</i>` : ''}</td>
                <td style="text-align:right;">${row.Bags || 0}</td>
                <td style="text-align:right;">${formatNumber(row.Kgs)}</td>
                <td style="text-align:right;">${formatNumber(row.Quintals)}</td>
                <td style="text-align:right;">${formatNumber(row.Rate)} : ${row.Condition || ''}</td>
              </tr>
            `
          )
          .join('') + `
            <tr style="font-weight:700; background:#f6f6f6;">
              <td colspan="6">Grand Total</td>
              <td style="text-align:right;">${formatNumber(riceGrandTotals.quintals)}</td>
              <td style="text-align:right;">&nbsp;</td>
            </tr>
          `
      : `
          <tr>
            <td colspan="8" style="text-align:center; padding: 18px;">No records found.</td>
          </tr>
        `;

    const brandRows = riceBrandSummaryRows.length
      ? riceBrandSummaryRows
          .map(
            (row) => `
              <tr>
                <td>${row.itemName || '—'} - ${row.brand || '—'}</td>
                <td style="text-align:right;">${formatNumber(row.kgs)}</td>
                <td style="text-align:right;">${row.bags || 0}</td>
                <td style="text-align:right;">${formatNumber(row.quintals)}</td>
              </tr>
            `
          )
          .join('') + `
              <tr style="font-weight:700; background:#f6f6f6;">
                <td>Grand Total</td>
                <td style="text-align:right;">${formatNumber(riceBrandGrandTotal.kgs)}</td>
                <td style="text-align:right;">${riceBrandGrandTotal.bags}</td>
                <td style="text-align:right;">${formatNumber(riceBrandGrandTotal.quintals)}</td>
              </tr>
            `
      : `
          <tr>
            <td colspan="4" style="text-align:center; padding: 18px;">No item-brand breakdown available.</td>
          </tr>
        `;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Rice Summary</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              margin: 28px;
              color: #111;
            }
            h2, h3 {
              margin: 0 0 10px 0;
            }
            .header {
              margin-bottom: 18px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin: 0 0 26px 0;
              page-break-inside: avoid;
            }
            th, td {
              border: 1px solid #333;
              padding: 7px 9px;
              text-align: left;
              vertical-align: top;
            }
            th {
              background: #f3f3f3;
              font-weight: 700;
            }
            .muted {
              color: #444;
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>Rice Summary</h2>
            <div class="muted">Showing: ${riceReportName}</div>
          </div>

          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Order Id</th>
                <th>Shop</th>
                <th>Item-Brand</th>
                <th style="text-align:right;">Bags</th>
                <th style="text-align:right;">Kgs</th>
                <th style="text-align:right;">Quintals</th>
                <th style="text-align:right;">Rate</th>
              </tr>
            </thead>
            <tbody>
              ${riceRows}
            </tbody>
          </table>

          <h3>Item-Brand Summary</h3>
          <table>
            <thead>
              <tr>
                <th>Item-Brand</th>
                <th style="text-align:right;">Kgs</th>
                <th style="text-align:right;">Total Bags</th>
                <th style="text-align:right;">Total Quintals</th>
              </tr>
            </thead>
            <tbody>
              ${brandRows}
            </tbody>
          </table>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 300);
  };

  const handlePrintDailyReport = () => {
    const printWindow = window.open('', '_blank', 'width=1200,height=900');
    if (!printWindow) {
      window.print();
      return;
    }

    const dailyRows = groupedDailyRows.length
      ? groupedDailyRows
          .map((row, index) => {
            const agentCell = row.showAgent
              ? `<td rowspan="${row.agentRowSpan}" style="vertical-align:top; font-weight:700;">${row.agentName || '—'}</td>`
              : '';
            const shopCell = row.showShop
              ? `<td rowspan="${row.shopRowSpan}" style="vertical-align:top;">${row.shopName || '—'}<br />${row.place || '—'}</td>`
              : '';
            return `
              <tr>
                ${agentCell}
                ${shopCell}
                <td>${row.itemName || '—'} • ${row.brand || '—'}</td>
                <td style="text-align:right;">${row.bags || 0}</td>
                <td style="text-align:right;">${formatNumber(row.kgs)}</td>
                <td style="text-align:right;">${formatNumber(row.quintals)}</td>
                <td style="text-align:right;">${formatNumber(row.rate)}</td>
                <td style="text-align:right;">${formatNumber(row.amount)}</td>
              </tr>
            `;
          })
          .join('') + `
            <tr style="font-weight:700; background:#f6f6f6;">
              <td colspan="3">Grand Total</td>
              <td style="text-align:right;">${dailyTotals.bags}</td>
              <td style="text-align:right;">${formatNumber(dailyTotals.kgs)}</td>
              <td style="text-align:right;">${formatNumber(dailyTotals.quintals)}</td>
              <td style="text-align:right;">&nbsp;</td>
              <td style="text-align:right;">${formatNumber(dailyTotals.amount)}</td>
            </tr>
          `
      : `
          <tr>
            <td colspan="8" style="text-align:center; padding: 18px;">No delivery rows found for that date.</td>
          </tr>
        `;

    const typeRows = dailyTypeTotals.length
      ? dailyTypeTotals
          .map(
            (row, index) => `
              <tr style="font-weight:700; background:#f6f6f6;">
                <td>${row.type || '—'}</td>
                <td>Type total</td>
                <td style="text-align:right;">${formatNumber(row.totalQuintals)}</td>
                <td style="text-align:right;">&nbsp;</td>
                <td style="text-align:right;">${formatNumber(row.totalAmount)}</td>
              </tr>
              ${(row.items || []).map((item) => `
                <tr>
                  <td></td>
                  <td>${item.ItemName || '—'}</td>
                  <td style="text-align:right;">${formatNumber(item.Quintals)}</td>
                  <td style="text-align:right;">${formatNumber(item.AvgRate)}</td>
                  <td style="text-align:right;">${formatNumber(item.Amount)}</td>
                </tr>
              `).join('')}
            `
          )
          .join('') + `
              <tr style="font-weight:700; background:#f6f6f6;">
                <td colspan="2">Grand Total</td>
                <td style="text-align:right;">${formatNumber(dailyTypeGrandTotal.quintals)}</td>
                <td style="text-align:right;">&nbsp;</td>
                <td style="text-align:right;">${formatNumber(dailyTypeGrandTotal.amount)}</td>
              </tr>
            `
      : `
          <tr>
            <td colspan="5" style="text-align:center; padding: 18px;">No type totals available.</td>
          </tr>
        `;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Daily Delivery Report</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              margin: 28px;
              color: #111;
            }
            h2, h3 {
              margin: 0 0 10px 0;
            }
            .header {
              margin-bottom: 18px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin: 0 0 26px 0;
              page-break-inside: avoid;
            }
            th, td {
              border: 1px solid #333;
              padding: 7px 9px;
              text-align: left;
              vertical-align: top;
            }
            th {
              background: #f3f3f3;
              font-weight: 700;
            }
            .muted {
              color: #444;
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>Daily Delivery Report</h2>
            <div class="muted">Date: ${selectedDate}</div>
          </div>

          <h3>Delivery Summary</h3>
          <table>
            <thead>
              <tr>
                <th>Agent</th>
                <th>Order / Shop</th>
                <th>Item & Brand</th>
                <th style="text-align:right;">Bags</th>
                <th style="text-align:right;">Kgs</th>
                <th style="text-align:right;">Qtls</th>
                <th style="text-align:right;">Rate</th>
                <th style="text-align:right;">Total Amount</th>
              </tr>
            </thead>
            <tbody>
              ${dailyRows}
            </tbody>
          </table>

          <h3>Type Summary</h3>
          <table>
            <thead>
              <tr>
                <th>Type</th>
                <th>Item</th>
                <th style="text-align:right;">Quintals</th>
                <th style="text-align:right;">Avg Rate</th>
                <th style="text-align:right;">Total Amount</th>
              </tr>
            </thead>
            <tbody>
              ${typeRows}
            </tbody>
          </table>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 300);
  };

  return (
    <Box>
      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', md: 'center' }} spacing={2}>
            <Box>
              <Typography variant="h5">Operational reports</Typography>
              <Typography variant="body2" color="text.secondary">
                Review active orders, inventory distribution and daily delivery summaries in one place.
              </Typography>
            </Box>
            <Chip label="Live analytics" color="primary" variant="outlined" />
          </Stack>
        </CardContent>
      </Card>

      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Tabs value={view} onChange={(_, nextView) => setView(nextView)} variant="scrollable" scrollButtons="auto">
            <Tab value="agent" label="Agent report" icon={<AssessmentRoundedIcon />} iconPosition="start" />
            <Tab value="allAgents" label="All agents report" icon={<AssessmentRoundedIcon />} iconPosition="start" />
            <Tab value="riceSummary" label="Rice summary" icon={<Inventory2RoundedIcon />} iconPosition="start" />
            <Tab value="check" label="Check report" icon={<AssessmentRoundedIcon />} iconPosition="start" />
            <Tab value="daily" label="Daily delivery" icon={<CalendarTodayRoundedIcon />} iconPosition="start" />
          </Tabs>

          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mt: 2 }}>
            {view === 'riceSummary' ? (
              <TextField
                select
                label="Rice Type"
                value={selectedRiceId}
                onChange={(event) => setSelectedRiceId(event.target.value)}
                sx={{ minWidth: { xs: '100%', md: 220 } }}
              >
                <MenuItem value="all">All Rice</MenuItem>
                {riceTypes.map((rice) => (
                  <MenuItem key={rice.RiceId} value={String(rice.RiceId)}>
                    {rice.Name}
                  </MenuItem>
                ))}
              </TextField>
            ) : view !== 'daily' && view !== 'check' ? (
              <TextField
                select
                label="Agent"
                value={selectedAgentId}
                onChange={(event) => setSelectedAgentId(event.target.value)}
                sx={{ minWidth: { xs: '100%', md: 220 } }}
              >
                <MenuItem value="all">All agents</MenuItem>
                {agents.map((agent) => (
                  <MenuItem key={agent.AgentId} value={String(agent.AgentId)}>
                    {agent.AgentName}
                  </MenuItem>
                ))}
              </TextField>
            ) : null}

            {view === 'daily' ? (
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                alignItems={{ xs: 'stretch', sm: 'center' }}
                sx={{ width: { xs: '100%', md: 'auto' } }}
              >
                <Stack direction="row" spacing={0.5} alignItems="center">
                  <Tooltip title="Previous day">
                    <IconButton onClick={() => changeSelectedDate(-1)} aria-label="Previous day">
                      <ChevronLeftRoundedIcon />
                    </IconButton>
                  </Tooltip>
                  <TextField
                    label="Delivery date"
                    type="date"
                    value={selectedDate}
                    onChange={(event) => setSelectedDate(event.target.value)}
                    InputLabelProps={{ shrink: true }}
                  />
                  <Tooltip title="Next day">
                    <IconButton onClick={() => changeSelectedDate(1)} aria-label="Next day">
                      <ChevronRightRoundedIcon />
                    </IconButton>
                  </Tooltip>
                </Stack>
                <TextField
                  size="small"
                  label="Search vehicle, shop, or agent"
                  placeholder="Search by vehicle, shop, or agent"
                  value={dailySearchText}
                  onChange={(event) => setDailySearchText(event.target.value)}
                  sx={{ minWidth: { xs: '100%', sm: 260 } }}
                />
              </Stack>
            ) : view === 'check' ? (
              <Button variant="outlined" onClick={loadCheckReport}>Refresh</Button>
            ) : (
              <Button variant="outlined" onClick={() => {
                if (view === 'agent') {
                  loadAgentReport(selectedAgentId);
                } else if (view === 'allAgents') {
                  const reportAgentId = selectedAgentId === 'all' ? 'all' : selectedAgentId;
                  loadAgentReport(reportAgentId);
                } else if (view === 'items') {
                  loadItemReport(selectedAgentId);
                } else if (view === 'riceSummary') {
                  loadRiceSummaryReport(selectedRiceId);
                } else if (view === 'check') {
                  loadCheckReport();
                }
              }}>
                Refresh
              </Button>
            )}
          </Stack>
        </CardContent>
      </Card>

      {loading ? (
        <Card variant="outlined">
          <CardContent>
            <Stack direction="row" spacing={2} alignItems="center" justifyContent="center" sx={{ py: 4 }}>
              <CircularProgress size={24} />
              <Typography color="text.secondary">Preparing report data…</Typography>
            </Stack>
          </CardContent>
        </Card>
      ) : view === 'agent' ? (
        <Card variant="outlined">
          <CardContent>
            <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} spacing={2} sx={{ mb: 2 }}>
              <Box>
                <Typography variant="h6" sx={{ fontSize: '1.35rem' }}>Orders summary</Typography>
                <Typography variant="body2" color="text.secondary">Item totals and brand-wise quantity summary</Typography>
              </Box>
              <Stack direction="row" spacing={1}>
                <Button variant="outlined" onClick={handlePrintAgentSummary}>Print report</Button>
                <Button variant="contained" color="success" onClick={handleShareAgentSummaryWhatsApp}>WhatsApp</Button>
              </Stack>
            </Stack>

            <Box id="agent-summary-print-area" sx={{ width: '100%', maxWidth: 1100, mr: 'auto' }}>
              <Card variant="outlined" sx={{ mb: 2, width: '100%' }}>
                <CardContent>
                  <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600, fontSize: '1.1rem' }}>Item summary</Typography>
                  <TableContainer component={Paper} variant="outlined" sx={{ '& .MuiTableCell-root': { px: 1.25, py: 0.9, fontSize: '0.95rem' } }}>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell width="20%">Item</TableCell>
                          <TableCell width="20%" align="right">Quintals</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {agentItemSummaryRows.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={2} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                              No agent activity for the selected filter.
                            </TableCell>
                          </TableRow>
                        ) : (
                          <>
                            {agentItemSummaryRows.map((row, index) => (
                              <TableRow key={`${row.item}-${index}`} hover>
                                <TableCell>{row.item}</TableCell>
                                <TableCell align="right">{formatNumber(row.quintals)}</TableCell>
                              </TableRow>
                            ))}
                            <TableRow sx={{ backgroundColor: 'rgba(0, 0, 0, 0.03)' }}>
                              <TableCell sx={{ fontWeight: 700 }}>Grand Total</TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(agentItemGrandTotal.quintals)}</TableCell>
                            </TableRow>
                          </>
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </CardContent>
              </Card>

              <Card variant="outlined" sx={{ width: '100%' }}>
                <CardContent>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 600, fontSize: '1.1rem' }}>Brand-wise Summary</Typography>
                    <Button variant="outlined" size="small" onClick={handleCaptureBrandSummary}>Capture table</Button>
                  </Stack>
                  <TableContainer component={Paper} variant="outlined" ref={brandSummaryTableRef} sx={{ '& .MuiTableCell-root': { px: 1.25, py: 0.9, fontSize: '0.95rem' } }}>
                    <Table size="small" sx={{ tableLayout: 'fixed' }}>
                      <TableHead>
                        <TableRow>
                          <TableCell>Item</TableCell>
                          <TableCell>Brand</TableCell>
                          <TableCell align="right">Kgs</TableCell>
                          <TableCell align="right">Total Bags</TableCell>
                          <TableCell align="right">Quintals</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {agentBrandSummaryRows.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={5} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                              No Brand-wise Summary available.
                            </TableCell>
                          </TableRow>
                        ) : (
                          <>
                            {agentBrandSummaryRows.map((row, index) => (
                              <TableRow key={`${row.item}-${row.brand}-${row.kgs}-${index}`} hover>
                                {row.showItem ? (
                                  <TableCell rowSpan={row.itemRowSpan} sx={{ verticalAlign: 'top', fontWeight: 600 }}>
                                    {row.item}
                                    <Box component="span" sx={{ color: 'text.secondary', fontSize: '0.8rem', ml: 1 }}>
                                      ({formatNumber(row.itemTotalQuintals)} qtls)
                                    </Box>
                                  </TableCell>
                                ) : null}
                                {row.showBrand ? (
                                  <TableCell rowSpan={row.brandRowSpan} sx={{ verticalAlign: 'top' }}>
                                    {row.brand}
                                  </TableCell>
                                ) : null}
                                <TableCell align="right">{formatNumber(row.kgs)}</TableCell>
                                <TableCell align="right">{row.bags}</TableCell>
                                <TableCell align="right">{formatNumber(row.quintals)}</TableCell>
                              </TableRow>
                            ))}
                            <TableRow sx={{ backgroundColor: 'rgba(0, 0, 0, 0.03)' }}>
                              <TableCell colSpan={2} sx={{ fontWeight: 700 }}>Grand Total</TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(agentBrandGrandTotal.kgs)}</TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700 }}>{agentBrandGrandTotal.bags}</TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(agentBrandGrandTotal.quintals)}</TableCell>
                            </TableRow>
                          </>
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </CardContent>
              </Card>
            </Box>
          </CardContent>
        </Card>
      ) : view === 'allAgents' ? (
        <Card variant="outlined">
          <CardContent>
            <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} spacing={2} sx={{ mb: 2 }}>
              <Box>
                <Typography variant="h6">{selectedAgentId === 'all' ? 'All agents report' : `${selectedAgentName} report`}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {selectedAgentId === 'all'
                    ? 'Grouped order-wise breakdown for every agent'
                    : `Order-wise data for ${selectedAgentName}`}
                </Typography>
              </Box>
              <Button variant="outlined" onClick={handlePrintAllAgentsReport}>Print report</Button>
            </Stack>

            <Box sx={{ display: 'grid', gap: 2 }}>
              {allAgentSections.length === 0 ? (
                <Card variant="outlined">
                  <CardContent>
                    <Typography color="text.secondary" align="center" sx={{ py: 3 }}>
                      {selectedAgentId === 'all' ? 'No data available for all agents.' : `No data available for ${selectedAgentName}.`}
                    </Typography>
                  </CardContent>
                </Card>
              ) : (
                allAgentSections.map((section) => (
                  <Card key={section.agentId} variant="outlined">
                    <CardContent>
                      <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 700 }}>
                        {section.agentName} - {formatDate(new Date().toISOString())}
                      </Typography>

                      <TableContainer component={Paper} variant="outlined">
                        <Table size="small" sx={{ '& .MuiTableCell-root': { fontSize: '1rem', py: 1.25 } }}>
                          <TableHead>
                            <TableRow>
                              <TableCell sx={{ minWidth: 180, fontWeight: 700, fontSize: '1rem' }}>Order</TableCell>
                              <TableCell sx={{ fontWeight: 700, fontSize: '1rem' }}>Date</TableCell>
                              <TableCell sx={{ fontWeight: 700, fontSize: '1rem' }}>Order ID</TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700, fontSize: '1rem' }}>Total Qtls</TableCell>
                              <TableCell sx={{ fontWeight: 700, fontSize: '1rem' }}>Item - Brand</TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700, fontSize: '1rem' }}>Bags</TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700, fontSize: '1rem' }}>Kgs</TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700, fontSize: '1rem' }}>Qtls</TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700, fontSize: '1rem' }}>Rate</TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {section.orders.flatMap((order) =>
                              order.rows.map((row, index) => (
                                  <TableRow key={`${section.agentId}-${order.orderId}-${row.ItemName}-${index}`}>
                                    {index === 0 ? (
                                      <TableCell rowSpan={order.rows.length} sx={{ verticalAlign: 'top', fontWeight: 600, backgroundColor: 'rgba(0,0,0,0.02)' }}>
                                        <Box component="span" sx={{ display: 'block', fontWeight: 700 }}>{row.ShopName}{row.Place ? ` - ${row.Place}` : ''}</Box>
                                        {row.PhoneNumber ? <Box component="span" sx={{ display: 'block' }}>{row.PhoneNumber}</Box> : null}
                                      </TableCell>
                                    ) : null}
                                    {index === 0 ? (
                                      <>
                                        <TableCell rowSpan={order.rows.length} sx={{ verticalAlign: 'top' }}>{formatDate(row.Date)}</TableCell>
                                        <TableCell rowSpan={order.rows.length} sx={{ verticalAlign: 'top' }}>{row.OrderId}</TableCell>
                                        <TableCell rowSpan={order.rows.length} align="right" sx={{ verticalAlign: 'top' }}>{formatNumber(order.quintals)}</TableCell>
                                      </>
                                    ) : null}

                                    <TableCell>
                                      {row.ItemName} - {row.Brand}
                                      {row.Notes ? <Box component="span" sx={{ display: 'block', fontStyle: 'italic', color: 'text.secondary' }}>{row.Notes}</Box> : null}
                                    </TableCell>
                                    <TableCell align="right">{row.Bags}</TableCell>
                                    <TableCell align="right">{formatNumber(row.Kgs)}</TableCell>
                                    <TableCell align="right">{formatNumber(row.Quintals)}</TableCell>
                                    <TableCell align="right">{row.Rate} : {row.Condition}</TableCell>
                                  </TableRow>
                              ))
                            )}
                          </TableBody>
                          <TableFooter>
                            <TableRow>
                              <TableCell colSpan={7} align="right" sx={{ fontWeight: 700 }}>Grand Total</TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(section.grandTotalQuintals)}</TableCell>
                              <TableCell />
                            </TableRow>
                          </TableFooter>
                        </Table>
                      </TableContainer>
                    </CardContent>
                  </Card>
                ))
              )}
            </Box>
          </CardContent>
        </Card>
      ) : view === 'check' ? (
        <Card variant="outlined">
          <CardContent>
            <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} spacing={2} sx={{ mb: 2 }}>
              <Box>
                <Typography variant="h6">Check report</Typography>
                <Typography variant="body2" color="text.secondary">Open orders awaiting delivery</Typography>
              </Box>
              <Button variant="outlined" onClick={handlePrintCheckReport}>Print report</Button>
            </Stack>
            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Order Id</TableCell>
                    <TableCell>Shop</TableCell>
                    <TableCell>Item - Brand</TableCell>
                    <TableCell align="right">Bags</TableCell>
                    <TableCell align="right">Kgs</TableCell>
                    <TableCell align="right">Quintals</TableCell>
                    <TableCell align="right">Rate</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {groupedCheckRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center" sx={{ py: 3, color: 'text.secondary' }}>No records found.</TableCell>
                    </TableRow>
                  ) : groupedCheckRows.map((row, index) => (
                    <TableRow key={`${row.OrderId}-${row.ItemName}-${row.Brand}-${index}`} hover>
                      {row.showGroup ? <TableCell rowSpan={row.groupRowSpan} sx={{ verticalAlign: 'top' }}>{formatDate(row.Date)}</TableCell> : null}
                      {row.showGroup ? <TableCell rowSpan={row.groupRowSpan} sx={{ verticalAlign: 'top' }}>{row.OrderId}</TableCell> : null}
                      {row.showGroup ? <TableCell rowSpan={row.groupRowSpan} sx={{ verticalAlign: 'top' }}>{row.ShopName || '—'}{row.Place ? `, ${row.Place}` : ''}</TableCell> : null}
                      <TableCell>{row.ItemName || '—'} - {row.Brand || '—'}</TableCell>
                      <TableCell align="right">{row.Bags || 0}</TableCell>
                      <TableCell align="right">{formatNumber(row.Kgs)}</TableCell>
                      <TableCell align="right">{formatNumber(row.Quintals)}</TableCell>
                      <TableCell align="right">{formatNumber(row.Rate)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      ) : view === 'riceSummary' ? (
        <Card variant="outlined">
          <CardContent>
            <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} spacing={2} sx={{ mb: 2 }}>
              <Box>
                <Typography variant="h6">Rice Summary</Typography>
                <Typography variant="body2" color="text.secondary">Showing: {riceReportName}</Typography>
              </Box>
              <Button variant="outlined" onClick={handlePrintRiceSummary}>Print report</Button>
            </Stack>

            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Order Id</TableCell>
                    <TableCell>Shop</TableCell>
                    <TableCell>Item-Brand</TableCell>
                    <TableCell align="right">Bags</TableCell>
                    <TableCell align="right">Kgs</TableCell>
                    <TableCell align="right">Quintals</TableCell>
                    <TableCell align="right">Rate</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {riceDetailRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                        No records found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    <>
                      {riceDetailRows.map((row, index) => (
                        <TableRow key={`${row.OrderId}-${row.ItemName}-${row.Brand}-${index}`} hover>
                          <TableCell>{formatDate(row.Date)}</TableCell>
                          <TableCell>{row.OrderId}</TableCell>
                          <TableCell>
                            {row.ShopName}
                            {row.Place ? `, ${row.Place}` : ''}
                            {row.PhoneNumber ? <Box component="div" sx={{ color: 'text.secondary', fontSize: '0.75rem' }}>{row.PhoneNumber}</Box> : null}
                          </TableCell>
                          <TableCell>
                            {row.ItemName}-{row.Brand}
                            {row.Notes ? <Box component="div" sx={{ fontStyle: 'italic', color: 'text.secondary', mt: 0.5 }}>{row.Notes}</Box> : null}
                          </TableCell>
                          <TableCell align="right">{row.Bags || 0}</TableCell>
                          <TableCell align="right">{formatNumber(row.Kgs)}</TableCell>
                          <TableCell align="right">{formatNumber(row.Quintals)}</TableCell>
                          <TableCell align="right">{formatNumber(row.Rate)} : {row.Condition || ''}</TableCell>
                        </TableRow>
                      ))}
                      <TableRow sx={{ backgroundColor: 'rgba(0, 0, 0, 0.03)' }}>
                        <TableCell colSpan={6} sx={{ fontWeight: 700 }}>Grand Total</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(riceGrandTotals.quintals)}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}></TableCell>
                      </TableRow>
                    </>
                  )}
                </TableBody>
              </Table>
            </TableContainer>

            <Card variant="outlined" sx={{ mt: 3 }}>
              <CardContent>
                <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>Item-Brand Summary</Typography>
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Item-Brand</TableCell>
                        <TableCell align="right">Kgs</TableCell>
                        <TableCell align="right">Total Bags</TableCell>
                        <TableCell align="right">Total Quintals</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {riceBrandSummaryRows.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                            No item-brand breakdown available.
                          </TableCell>
                        </TableRow>
                      ) : (
                        <>
                          {riceBrandSummaryRows.map((row, index) => (
                            <TableRow key={`${row.itemName}-${row.brand}-${index}`} hover>
                              <TableCell>{row.itemName} - {row.brand}</TableCell>
                              <TableCell align="right">{formatNumber(row.kgs)}</TableCell>
                              <TableCell align="right">{row.bags}</TableCell>
                              <TableCell align="right">{formatNumber(row.quintals)}</TableCell>
                            </TableRow>
                          ))}
                          <TableRow sx={{ backgroundColor: 'rgba(0, 0, 0, 0.03)' }}>
                            <TableCell sx={{ fontWeight: 700 }}>Grand Total</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(riceBrandGrandTotal.kgs)}</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 700 }}>{riceBrandGrandTotal.bags}</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(riceBrandGrandTotal.quintals)}</TableCell>
                          </TableRow>
                        </>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </CardContent>
            </Card>
          </CardContent>
        </Card>
      ) : view === 'items' ? (
        <Grid container spacing={2.5}>
          <Grid item xs={12} lg={5}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="h6" sx={{ mb: 2 }}>Item distribution</Typography>
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Item</TableCell>
                        <TableCell>Brand</TableCell>
                        <TableCell align="right">Bags</TableCell>
                        <TableCell align="right">Qtls</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {itemSummary.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                            No inventory summary available.
                          </TableCell>
                        </TableRow>
                      ) : (
                        itemSummary.map((row, index) => (
                          <TableRow key={`${row.ItemName}-${row.Brand}-${index}`} hover>
                            <TableCell>{row.ItemName || '—'}</TableCell>
                            <TableCell>{row.Brand || '—'}</TableCell>
                            <TableCell align="right">{row.Bags || 0}</TableCell>
                            <TableCell align="right">{formatNumber(row.Quintals)}</TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} lg={7}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="h6" sx={{ mb: 2 }}>Detailed breakdown</Typography>
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Item</TableCell>
                        <TableCell>Brand</TableCell>
                        <TableCell align="right">Kgs</TableCell>
                        <TableCell align="right">Qtls</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {itemDetails.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                            No detailed inventory rows available.
                          </TableCell>
                        </TableRow>
                      ) : (
                        itemDetails.map((row, index) => (
                          <TableRow key={`${row.ItemName}-${row.Brand}-${row.Kgs}-${index}`} hover>
                            <TableCell>{row.ItemName || '—'}</TableCell>
                            <TableCell>{row.Brand || '—'}</TableCell>
                            <TableCell align="right">{formatNumber(row.Kgs)}</TableCell>
                            <TableCell align="right">{formatNumber(row.Quintals)}</TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      ) : (
        <Card variant="outlined">
          <CardContent>
            <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} spacing={2} sx={{ mb: 2 }}>
              <Box>
                <Typography variant="h6">Daily delivery report</Typography>
                <Typography variant="body2" color="text.secondary">Delivered orders for {selectedDate}</Typography>
              </Box>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                <Chip label={`Bags ${dailyTotals.bags}`} color="primary" variant="outlined" />
                <Chip label={`Qtls ${formatNumber(dailyTotals.quintals)}`} color="success" variant="outlined" />
                <Button variant="outlined" onClick={handlePrintDailyReport}>
                  Print report
                </Button>
              </Stack>
            </Stack>
            <Box id="daily-delivery-report-print-area">
              <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow>
                            <TableCell>Vehicle</TableCell>
                    <TableCell>Shop / Order / Agent</TableCell>
                    <TableCell>Item & Brand</TableCell>
                    <TableCell align="right">Bags</TableCell>
                    <TableCell align="right">Kgs</TableCell>
                    <TableCell align="right">Qtls</TableCell>
                    <TableCell align="right">Rate</TableCell>
                    <TableCell align="right">Total Amount</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {dailyFilteredReport.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                        {dailyReport.length === 0
                          ? 'No delivery rows found for that date.'
                          : 'No delivery rows match the search.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    <>
                      {groupedDailyRows.map((row, index) => (
                        <TableRow key={`${row.orderId}-${row.itemName}-${row.brand}-${index}`} hover>
                          {row.showVehicle ? (
                            <TableCell rowSpan={row.vehicleRowSpan} sx={{ verticalAlign: 'top', fontWeight: 600 }}>
                              <Box>{row.vehicleNumber}</Box>
                              <Box sx={{ mt: 0.5, fontSize: '0.8rem', fontWeight: 600 }}>
                                Total: {formatNumber(row.vehicleQuintals)} Qtls
                              </Box>
                              <Box sx={{ fontSize: '0.8rem', fontWeight: 600 }}>
                                Value: {formatNumber(row.vehicleAmount)}
                              </Box>
                              <Box sx={{ mt: 0.5, fontSize: '0.75rem', color: 'text.secondary' }}>
                                {row.vehicleBagsByKgs.map(([kgs, summary]) => (
                                  <Box key={kgs}>
                                    {kgs} kg: {summary.bags} bags, {formatNumber(summary.quintals)} Qtls
                                  </Box>
                                ))}
                              </Box>
                            </TableCell>
                          ) : null}
                          {row.showOrderShop ? (
                            <TableCell rowSpan={row.orderShopRowSpan} sx={{ verticalAlign: 'top' }}>
                              <Box component="div" sx={{ fontWeight: 700 }}>{row.shopName || '—'}</Box>
                              <Box component="div" color="text.secondary">{row.place || '—'}</Box>
                              <Box component="div" sx={{ fontWeight: 600 }}>#{row.orderId}</Box>
                              <Box component="div">{row.agentName}</Box>
                            </TableCell>
                          ) : null}
                          <TableCell>{`${row.itemName} • ${row.brand}`}</TableCell>
                          <TableCell align="right">{row.bags || 0}</TableCell>
                          <TableCell align="right">{formatNumber(row.kgs)}</TableCell>
                          <TableCell align="right">{formatNumber(row.quintals)}</TableCell>
                          <TableCell align="right">{formatNumber(row.rate)}</TableCell>
                          <TableCell align="right">{formatNumber(row.amount)}</TableCell>
                        </TableRow>
                      ))}
                      <TableRow sx={{ backgroundColor: 'rgba(0, 0, 0, 0.03)' }}>
                        <TableCell colSpan={3} sx={{ fontWeight: 700 }}>Grand Total</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>{dailyTotals.bags}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(dailyTotals.kgs)}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(dailyTotals.quintals)}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}></TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(dailyTotals.amount)}</TableCell>
                      </TableRow>
                    </>
                  )}
                </TableBody>
              </Table>
              </TableContainer>

              <Card variant="outlined" sx={{ mt: 3 }}>
                <CardContent>
                  <Typography variant="h6" sx={{ mb: 2 }}>Type summary</Typography>
                  <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Type</TableCell>
                        <TableCell>Item</TableCell>
                        <TableCell align="right">Quintals</TableCell>
                        <TableCell align="right">Avg Rate</TableCell>
                        <TableCell align="right">Total Amount</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {dailyTypeTotals.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                            No type totals available.
                          </TableCell>
                        </TableRow>
                      ) : (
                        <>
                          {dailyTypeTotals.map((row, index) => (
                            <React.Fragment key={`${row.type}-${index}`}>
                              <TableRow sx={{ backgroundColor: 'rgba(0, 0, 0, 0.03)' }}>
                                <TableCell sx={{ fontWeight: 700 }}>{row.type}</TableCell>
                                <TableCell sx={{ fontWeight: 700 }}>Type total</TableCell>
                                <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(row.totalQuintals)}</TableCell>
                                <TableCell align="right">—</TableCell>
                                <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(row.totalAmount)}</TableCell>
                              </TableRow>
                              {(row.items || []).map((item, itemIndex) => (
                                <TableRow key={`${row.type}-${item.ItemName}-${itemIndex}`} hover>
                                  <TableCell />
                                  <TableCell>{item.ItemName || '—'}</TableCell>
                                  <TableCell align="right">{formatNumber(item.Quintals)}</TableCell>
                                  <TableCell align="right">{formatNumber(item.AvgRate)}</TableCell>
                                  <TableCell align="right">{formatNumber(item.Amount)}</TableCell>
                                </TableRow>
                              ))}
                            </React.Fragment>
                          ))}
                          <TableRow sx={{ backgroundColor: 'rgba(0, 0, 0, 0.03)' }}>
                            <TableCell colSpan={2} sx={{ fontWeight: 700 }}>Grand Total</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(dailyTypeGrandTotal.quintals)}</TableCell>
                            <TableCell align="right">—</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(dailyTypeGrandTotal.amount)}</TableCell>
                          </TableRow>
                        </>
                      )}
                    </TableBody>
                  </Table>
                  </TableContainer>
                </CardContent>
              </Card>
            </Box>
          </CardContent>
        </Card>
      )}

      <Snackbar
        open={snackbar.open}
        autoHideDuration={3000}
        onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert severity={snackbar.severity} variant="filled">
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}

export default ReportsPanel;
