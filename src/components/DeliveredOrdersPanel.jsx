import React, { useEffect, useMemo, useState } from 'react';
import apiBase from '../apiBase';
import {
  Alert,
  Box,
  Card,
  CardContent,
  CircularProgress,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  Tooltip,
} from '@mui/material';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';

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

function DeliveredOrdersPanel() {
  const [selectedDate, setSelectedDate] = useState(getTodayString());
  const [orders, setOrders] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(false);
  const [deletingItemId, setDeletingItemId] = useState(null);
  const [error, setError] = useState('');

  const getAuthHeaders = () => {
    const token = localStorage.getItem('jwtToken');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const changeSelectedDate = (days) => {
    setSelectedDate((currentDate) => shiftDate(currentDate, days));
  };

  const handleDeleteItem = async (item) => {
    if (!window.confirm(
      `Remove ${item.ItemName || 'this item'} from the delivery? It will remain on order #${item.OrderId}.`
    )) {
      return;
    }

    setDeletingItemId(item.OrderItemId);
    setError('');
    try {
      const response = await fetch(
        `${apiBase}/api/orders/${item.OrderId}/items/delivery/unassign`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
          body: JSON.stringify({ OrderItemIds: [item.OrderItemId] }),
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Unable to remove item from delivery.');
      }
      setOrders((currentOrders) =>
        currentOrders.filter((row) => String(row.OrderItemId) !== String(item.OrderItemId))
      );
    } catch (deleteError) {
      setError(deleteError.message || 'Unable to remove item from delivery.');
    } finally {
      setDeletingItemId(null);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const loadDeliveredOrders = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await fetch(`${apiBase}/api/reports/daily-report/${selectedDate}`, {
          headers: getAuthHeaders(),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to load delivered orders.');
        if (!cancelled) setOrders(Array.isArray(data.orders) ? data.orders : []);
      } catch (loadError) {
        if (!cancelled) {
          setOrders([]);
          setError(loadError.message || 'Unable to load delivered orders.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadDeliveredOrders();
    return () => {
      cancelled = true;
    };
  }, [selectedDate]);

  const filteredOrders = useMemo(() => {
    const searchTerms = searchText.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    if (searchTerms.length === 0) return orders;

    return orders.filter((row) => {
      const searchableText = `${row.VehicleNumber || ''} ${row.ShopName || ''} ${row.AgentName || ''}`.toLocaleLowerCase();
      return searchTerms.every((term) => searchableText.includes(term));
    });
  }, [orders, searchText]);

  const groupedOrders = useMemo(() => {
    const deliveryMap = new Map();

    filteredOrders.forEach((row) => {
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
      const amount = Number(row.Amount) || 0;
      const kgsKey = row.Kgs == null ? '—' : String(row.Kgs);
      deliveryEntry.quintals += quintals;
      deliveryEntry.amount += amount;

      if (!deliveryEntry.bagsByKgs.has(kgsKey)) {
        deliveryEntry.bagsByKgs.set(kgsKey, { bags: 0, quintals: 0 });
      }
      const weightSummary = deliveryEntry.bagsByKgs.get(kgsKey);
      weightSummary.bags += Number(row.Bags) || 0;
      weightSummary.quintals += quintals;

      const orderShopKey = `${row.AgentId ?? row.AgentName ?? 'unknown'}|${row.OrderId ?? '—'}|${row.ShopName ?? '—'}|${row.Place ?? '—'}`;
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

    const groupedRows = [];
    deliveryMap.forEach((deliveryEntry) => {
      const orderShops = Array.from(deliveryEntry.orderShops.values());
      const vehicleRowSpan = orderShops.reduce((total, orderShop) => total + orderShop.items.length, 0);

      orderShops.forEach((orderShop, orderShopIndex) => {
        orderShop.items.forEach((item, itemIndex) => {
          groupedRows.push({
            ...item,
            vehicleNumber: deliveryEntry.vehicleNumber,
            vehicleQuintals: deliveryEntry.quintals,
            vehicleAmount: deliveryEntry.amount,
            vehicleBagsByKgs: Array.from(deliveryEntry.bagsByKgs.entries()),
            showVehicle: orderShopIndex === 0 && itemIndex === 0,
            vehicleRowSpan,
            agentName: orderShop.agentName,
            showOrderShop: itemIndex === 0,
            orderShopRowSpan: orderShop.items.length,
          });
        });
      });
    });

    return groupedRows;
  }, [filteredOrders]);

  const totals = useMemo(
    () => filteredOrders.reduce((summary, row) => ({
      bags: summary.bags + Number(row.Bags || 0),
      kgs: summary.kgs + Number(row.Kgs || 0),
      quintals: summary.quintals + Number(row.Quintals || 0),
      amount: summary.amount + Number(row.Amount || 0),
    }), { bags: 0, kgs: 0, quintals: 0, amount: 0 }),
    [filteredOrders]
  );

  const typeSummary = useMemo(() => {
    const typeMap = new Map();

    orders.forEach((row) => {
      const typeKey = String(row.TypeId ?? row.TypeName ?? 'Unknown');
      if (!typeMap.has(typeKey)) {
        typeMap.set(typeKey, {
          type: row.TypeName || '—',
          totalQuintals: 0,
          totalAmount: 0,
          items: new Map(),
        });
      }

      const type = typeMap.get(typeKey);
      const quintals = Number(row.Quintals) || 0;
      const amount = Number(row.Amount) || 0;
      const itemKey = String(row.ItemId ?? row.ItemName ?? 'Unknown');

      type.totalQuintals += quintals;
      type.totalAmount += amount;

      if (!type.items.has(itemKey)) {
        type.items.set(itemKey, {
          ItemName: row.ItemName || '—',
          Quintals: 0,
          Amount: 0,
        });
      }

      const item = type.items.get(itemKey);
      item.Quintals += quintals;
      item.Amount += amount;
    });

    const types = Array.from(typeMap.values())
      .map((type) => ({
        ...type,
        items: Array.from(type.items.values())
          .map((item) => ({
            ...item,
            AvgRate: item.Quintals > 0 ? item.Amount / item.Quintals : 0,
          }))
          .sort((first, second) => second.Amount - first.Amount),
      }))
      .sort((first, second) => second.totalAmount - first.totalAmount);

    return {
      types,
      grandTotal: types.reduce((summary, type) => ({
        quintals: summary.quintals + type.totalQuintals,
        amount: summary.amount + type.totalAmount,
      }), { quintals: 0, amount: 0 }),
    };
  }, [orders]);

  return (
    <Box>
      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', md: 'center' }} spacing={2}>
            <Box>
              <Typography variant="h5">Delivered orders</Typography>
              <Typography variant="body2" color="text.secondary">
                Review orders delivered on a selected date.
              </Typography>
            </Box>
            <Stack direction="row" spacing={0.5} alignItems="center" sx={{ width: { xs: '100%', md: 'auto' } }}>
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
                sx={{ flex: 1, minWidth: { xs: 0, md: 220 } }}
              />
              <Tooltip title="Next day">
                <IconButton onClick={() => changeSelectedDate(1)} aria-label="Next day">
                  <ChevronRightRoundedIcon />
                </IconButton>
              </Tooltip>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {error ? <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert> : null}

      <Card variant="outlined">
        <CardContent>
          <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} spacing={1} sx={{ mb: 2 }}>
            <Box>
              <Typography variant="h6">Delivery details</Typography>
              <Typography variant="body2" color="text.secondary">{selectedDate}</Typography>
            </Box>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'stretch', sm: 'center' }} sx={{ width: { xs: '100%', md: 'auto' } }}>
              <TextField
                size="small"
                label="Search vehicle, shop, or agent"
                placeholder="Search by vehicle, shop, or agent"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                sx={{ minWidth: { xs: '100%', sm: 240 } }}
              />
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                {filteredOrders.length} item records
              </Typography>
            </Stack>
          </Stack>

          {loading ? (
            <Stack direction="row" spacing={2} alignItems="center" justifyContent="center" sx={{ py: 5 }}>
              <CircularProgress size={24} />
              <Typography color="text.secondary">Loading delivered orders...</Typography>
            </Stack>
          ) : (
            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Vehicle</TableCell>
                    <TableCell>Shop / Order / Agent</TableCell>
                    <TableCell>Item &amp; Brand</TableCell>
                    <TableCell align="right">Bags</TableCell>
                    <TableCell align="right">Kgs</TableCell>
                    <TableCell align="right">Qtls</TableCell>
                    <TableCell align="right">Rate</TableCell>
                    <TableCell align="right">Amount</TableCell>
                    <TableCell align="right">Remove from delivery</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                        {orders.length === 0 ? 'No delivered orders found for this date.' : 'No orders match the search.'}
                      </TableCell>
                    </TableRow>
                  ) : groupedOrders.map((row, index) => (
                    <TableRow key={row.OrderItemId || `${row.OrderId}-${row.ItemName}-${row.Brand}-${index}`} hover>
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
                          <Box sx={{ fontWeight: 700 }}>{row.ShopName || '—'}</Box>
                          {row.Place ? <Box sx={{ color: 'text.secondary' }}>{row.Place}</Box> : null}
                          <Box>#{row.OrderId || '—'}</Box>
                          <Box>{row.agentName}</Box>
                        </TableCell>
                      ) : null}
                      <TableCell>{row.ItemName || '—'} • {row.Brand || '—'}</TableCell>
                      <TableCell align="right">{row.Bags || 0}</TableCell>
                      <TableCell align="right">{formatNumber(row.Kgs)}</TableCell>
                      <TableCell align="right">{formatNumber(row.Quintals)}</TableCell>
                      <TableCell align="right">{formatNumber(row.Rate)}</TableCell>
                      <TableCell align="right">{formatNumber(row.Amount)}</TableCell>
                      <TableCell align="right">
                        <Tooltip title="Remove from delivery">
                          <span>
                            <IconButton
                              size="small"
                              color="error"
                              aria-label={`Remove ${row.ItemName || 'item'} from delivery`}
                              onClick={() => handleDeleteItem(row)}
                              disabled={deletingItemId !== null}
                            >
                              <DeleteOutlineRoundedIcon fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredOrders.length > 0 ? (
                    <TableRow sx={{ backgroundColor: 'rgba(0, 0, 0, 0.03)' }}>
                      <TableCell colSpan={3} sx={{ fontWeight: 700 }}>Grand Total</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{totals.bags}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(totals.kgs)}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(totals.quintals)}</TableCell>
                      <TableCell />
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(totals.amount)}</TableCell>
                      <TableCell />
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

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
                {typeSummary.types.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                      No type totals available.
                    </TableCell>
                  </TableRow>
                ) : (
                  <>
                    {typeSummary.types.map((type, index) => (
                      <React.Fragment key={`${type.type}-${index}`}>
                        <TableRow sx={{ backgroundColor: 'rgba(0, 0, 0, 0.03)' }}>
                          <TableCell sx={{ fontWeight: 700 }}>{type.type}</TableCell>
                          <TableCell sx={{ fontWeight: 700 }}>Type total</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(type.totalQuintals)}</TableCell>
                          <TableCell align="right">—</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(type.totalAmount)}</TableCell>
                        </TableRow>
                        {type.items.map((item, itemIndex) => (
                          <TableRow key={`${type.type}-${item.ItemName}-${itemIndex}`} hover>
                            <TableCell />
                            <TableCell>{item.ItemName}</TableCell>
                            <TableCell align="right">{formatNumber(item.Quintals)}</TableCell>
                            <TableCell align="right">{formatNumber(item.AvgRate)}</TableCell>
                            <TableCell align="right">{formatNumber(item.Amount)}</TableCell>
                          </TableRow>
                        ))}
                      </React.Fragment>
                    ))}
                    <TableRow sx={{ backgroundColor: 'rgba(0, 0, 0, 0.03)' }}>
                      <TableCell colSpan={2} sx={{ fontWeight: 700 }}>Grand Total</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(typeSummary.grandTotal.quintals)}</TableCell>
                      <TableCell align="right">—</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(typeSummary.grandTotal.amount)}</TableCell>
                    </TableRow>
                  </>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

    </Box>
  );
}

export default DeliveredOrdersPanel;