import React, { useEffect, useMemo, useState } from 'react';
import apiBase from '../apiBase';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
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
import AddCircleOutlineRoundedIcon from '@mui/icons-material/AddCircleOutlineRounded';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';

const deliveryStatuses = [
  { value: 1, label: 'Loading' },
  { value: 2, label: 'Transport' },
  { value: 3, label: 'Delivered' },
];

function getTodayString() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${today.getFullYear()}-${month}-${day}`;
}

function shiftDate(dateString, days) {
  const [year, month, day] = dateString.split('-').map(Number);
  const date = new Date(year, month - 1, day + days);
  const shiftedMonth = String(date.getMonth() + 1).padStart(2, '0');
  const shiftedDay = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${shiftedMonth}-${shiftedDay}`;
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function DeliveriesPanel() {
  const [selectedDate, setSelectedDate] = useState(getTodayString());
  const [deliveries, setDeliveries] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingDelivery, setEditingDelivery] = useState(null);
  const [form, setForm] = useState({ DeliveryDate: selectedDate, VehicleNumber: '', Status: 3 });

  const getAuthHeaders = () => {
    const token = localStorage.getItem('jwtToken');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const changeSelectedDate = (days) => {
    setSelectedDate((currentDate) => shiftDate(currentDate, days));
    setNotice('');
  };

  const readResponse = async (response, fallback) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || fallback);
    return data;
  };

  useEffect(() => {
    let cancelled = false;
    const loadDeliveries = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await fetch(
          `${apiBase}/api/deliveries?date=${encodeURIComponent(selectedDate)}`,
          { headers: getAuthHeaders() }
        );
        const data = await readResponse(response, 'Unable to load deliveries.');
        if (!cancelled) setDeliveries(Array.isArray(data) ? data : []);
      } catch (loadError) {
        if (!cancelled) {
          setDeliveries([]);
          setError(loadError.message || 'Unable to load deliveries.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadDeliveries();
    return () => {
      cancelled = true;
    };
  }, [selectedDate, refreshKey]);

  const openCreateDialog = () => {
    setEditingDelivery(null);
    setForm({ DeliveryDate: selectedDate, VehicleNumber: '', Status: 3 });
    setError('');
    setDialogOpen(true);
  };

  const openEditDialog = (delivery) => {
    setEditingDelivery(delivery);
    setForm({
      DeliveryDate: delivery.DeliveryDate,
      VehicleNumber: delivery.VehicleNumber,
      Status: delivery.Status,
    });
    setError('');
    setDialogOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const response = await fetch(
        `${apiBase}/api/deliveries${editingDelivery ? `/${editingDelivery.Id}` : ''}`,
        {
          method: editingDelivery ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
          body: JSON.stringify({
            DeliveryDate: form.DeliveryDate,
            VehicleNumber: form.VehicleNumber.trim(),
            Status: editingDelivery ? Number(form.Status) : 3,
          }),
        }
      );
      await readResponse(response, `Unable to ${editingDelivery ? 'update' : 'create'} delivery.`);
      setDialogOpen(false);
      setNotice(`Delivery ${editingDelivery ? 'updated' : 'created'}.`);
      setRefreshKey((current) => current + 1);
    } catch (saveError) {
      setError(saveError.message || 'Unable to save delivery.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (delivery) => {
    if (!window.confirm(`Delete delivery for vehicle ${delivery.VehicleNumber}?`)) return;
    setError('');
    setNotice('');
    try {
      const response = await fetch(`${apiBase}/api/deliveries/${delivery.Id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      await readResponse(response, 'Unable to delete delivery.');
      setDeliveries((current) => current.filter((row) => row.Id !== delivery.Id));
      setNotice('Delivery deleted.');
    } catch (deleteError) {
      setError(deleteError.message || 'Unable to delete delivery.');
    }
  };

  const brandTotals = useMemo(() => {
    const totalsByBrand = new Map();

    deliveries.forEach((delivery) => {
      (delivery.Items || []).forEach((item) => {
        const rice = item.ItemName || '—';
        const brand = item.Brand || '—';
        const kgs = Number(item.Kgs) || 0;
        const key = `${rice}::${brand}::${kgs}`;

        if (!totalsByBrand.has(key)) {
          totalsByBrand.set(key, {
            rice,
            brand,
            kgs,
            bags: 0,
            totalKgs: 0,
            quintals: 0,
          });
        }

        const summary = totalsByBrand.get(key);
        summary.bags += Number(item.Bags) || 0;
        summary.totalKgs += Number(item.TotalKgs) || 0;
        summary.quintals += Number(item.Quintals) || 0;
      });
    });

    const rows = Array.from(totalsByBrand.values()).sort((first, second) =>
      first.rice.localeCompare(second.rice) ||
      first.brand.localeCompare(second.brand) ||
      first.kgs - second.kgs
    );

    const riceRowSpans = new Map();
    rows.forEach((row) => {
      riceRowSpans.set(row.rice, (riceRowSpans.get(row.rice) || 0) + 1);
    });

    let previousRice = null;
    return rows.map((row) => {
      const showRice = row.rice !== previousRice;
      previousRice = row.rice;
      return {
        ...row,
        showRice,
        riceRowSpan: showRice ? riceRowSpans.get(row.rice) : undefined,
      };
    });
  }, [deliveries]);

  const brandGrandTotals = useMemo(
    () => brandTotals.reduce((totals, row) => ({
      bags: totals.bags + row.bags,
      totalKgs: totals.totalKgs + row.totalKgs,
      quintals: totals.quintals + row.quintals,
    }), { bags: 0, totalKgs: 0, quintals: 0 }),
    [brandTotals]
  );

  return (
    <Box>
      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            justifyContent="space-between"
            alignItems={{ xs: 'stretch', md: 'center' }}
            spacing={2}
          >
            <Box>
              <Typography variant="h5">Deliveries</Typography>
              <Typography variant="body2" color="text.secondary">
                Track vehicle progress by delivery date.
              </Typography>
            </Box>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <Stack direction="row" spacing={0.5} alignItems="center">
                <Tooltip title="Previous day">
                  <IconButton
                    onClick={() => changeSelectedDate(-1)}
                    disabled={!selectedDate}
                    aria-label="Previous day"
                  >
                    <ChevronLeftRoundedIcon />
                  </IconButton>
                </Tooltip>
                <TextField
                  label="Delivery date"
                  type="date"
                  value={selectedDate}
                  onChange={(event) => {
                    setSelectedDate(event.target.value);
                    setNotice('');
                  }}
                  InputLabelProps={{ shrink: true }}
                  inputProps={{ 'aria-label': 'Filter deliveries by date' }}
                />
                <Tooltip title="Next day">
                  <IconButton
                    onClick={() => changeSelectedDate(1)}
                    disabled={!selectedDate}
                    aria-label="Next day"
                  >
                    <ChevronRightRoundedIcon />
                  </IconButton>
                </Tooltip>
              </Stack>
              <Button
                variant="contained"
                startIcon={<AddCircleOutlineRoundedIcon />}
                onClick={openCreateDialog}
                disabled={!selectedDate}
              >
                Add vehicle
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}

      <Card variant="outlined">
        <CardContent>
          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress size={28} />
            </Box>
          ) : (
            <>
              <Typography variant="h6" sx={{ mb: 2 }}>
                Vehicles for {selectedDate || 'selected date'}
              </Typography>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Vehicle number</TableCell>
                    <TableCell>Bags / quintals by kg</TableCell>
                    <TableCell>Rice / brand item totals</TableCell>
                    <TableCell align="right">Total quintals</TableCell>
                    <TableCell align="right">Total amount</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {deliveries.length ? deliveries.map((delivery) => (
                    <TableRow key={delivery.Id} hover>
                      <TableCell>{delivery.VehicleNumber}</TableCell>
                      <TableCell>
                        {delivery.BagsByKgs?.length ? delivery.BagsByKgs.map((summary) => (
                          <Box key={`${delivery.Id}-${summary.Kgs}`}>
                            {summary.Kgs ?? '—'} kg: {summary.Bags} bags / {formatNumber(summary.Quintals)} Qtls
                          </Box>
                        )) : '—'}
                      </TableCell>
                      <TableCell>
                        {delivery.Items?.length ? delivery.Items.map((item) => (
                          <Box key={`${delivery.Id}-${item.ItemId}-${item.Kgs}`}>
                            {item.ItemName || '—'} • {item.Brand || '—'} ({formatNumber(item.Kgs)} kg):
                            {' '}{item.Bags} bags, {formatNumber(item.TotalKgs)} kg, {formatNumber(item.Quintals)} Qtls
                          </Box>
                        )) : '—'}
                      </TableCell>
                      <TableCell align="right">{formatNumber(delivery.TotalQuintals)}</TableCell>
                      <TableCell align="right">₹{formatNumber(delivery.TotalAmount)}</TableCell>
                      <TableCell align="right">
                        <Button
                          size="small"
                          startIcon={<EditRoundedIcon />}
                          onClick={() => openEditDialog(delivery)}
                        >
                          Edit
                        </Button>
                        {!delivery.HasAssignedItems ? (
                          <Button
                            size="small"
                            color="error"
                            startIcon={<DeleteOutlineRoundedIcon />}
                            onClick={() => handleDelete(delivery)}
                          >
                            Delete
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  )) : (
                    <TableRow>
                      <TableCell colSpan={6} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                        No vehicles found for this date.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            </>
          )}
        </CardContent>
      </Card>

      <Card variant="outlined" sx={{ mt: 3 }}>
        <CardContent>
          <Typography variant="h6" sx={{ mb: 2 }}>
            Rice brand totals for {selectedDate || 'selected date'}
          </Typography>
          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress size={28} />
            </Box>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Rice</TableCell>
                    <TableCell>Brand</TableCell>
                    <TableCell align="right">Kgs per bag</TableCell>
                    <TableCell align="right">Bags</TableCell>
                    <TableCell align="right">Quintals</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {brandTotals.length ? brandTotals.map((row) => (
                    <TableRow key={`${row.rice}-${row.brand}-${row.kgs}`} hover>
                      {row.showRice ? (
                        <TableCell rowSpan={row.riceRowSpan} sx={{ verticalAlign: 'top', fontWeight: 700 }}>
                          {row.rice}
                        </TableCell>
                      ) : null}
                      <TableCell>{row.brand}</TableCell>
                      <TableCell align="right">{formatNumber(row.kgs)}</TableCell>
                      <TableCell align="right">{row.bags}</TableCell>
                      <TableCell align="right">{formatNumber(row.quintals)}</TableCell>
                    </TableRow>
                  )) : (
                    <TableRow>
                      <TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                        No rice brand totals found for this date.
                      </TableCell>
                    </TableRow>
                  )}
                  {brandTotals.length ? (
                    <TableRow sx={{ backgroundColor: 'rgba(0, 0, 0, 0.03)' }}>
                      <TableCell colSpan={3} sx={{ fontWeight: 700 }}>Grand total</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{brandGrandTotals.bags}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{formatNumber(brandGrandTotals.quintals)}</TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={dialogOpen}
        onClose={() => !saving && setDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>{editingDelivery ? 'Edit delivery' : 'Add vehicle'}</DialogTitle>
        <DialogContent>
          <Box component="form" id="delivery-form" onSubmit={handleSubmit} sx={{ pt: 1 }}>
            <Stack spacing={2}>
              <TextField
                label="Delivery date"
                type="date"
                value={form.DeliveryDate}
                onChange={(event) => setForm((current) => ({ ...current, DeliveryDate: event.target.value }))}
                InputLabelProps={{ shrink: true }}
                required
                fullWidth
              />
              <TextField
                label="Vehicle number"
                value={form.VehicleNumber}
                onChange={(event) => setForm((current) => ({ ...current, VehicleNumber: event.target.value }))}
                required
                fullWidth
                autoFocus
              />
              {editingDelivery && (
                <FormControl fullWidth required>
                  <InputLabel id="delivery-status-label">Status</InputLabel>
                  <Select
                    labelId="delivery-status-label"
                    label="Status"
                    value={form.Status}
                    onChange={(event) => setForm((current) => ({ ...current, Status: event.target.value }))}
                  >
                    {deliveryStatuses.map((status) => (
                      <MenuItem key={status.value} value={status.value}>
                        {status.value} - {status.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              )}
            </Stack>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
          <Button type="submit" form="delivery-form" variant="contained" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default DeliveriesPanel;
