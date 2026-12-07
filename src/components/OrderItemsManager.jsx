import React, { useEffect, useMemo, useRef, useState } from 'react';
import apiBase from '../apiBase';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddCircleOutlineRoundedIcon from '@mui/icons-material/AddCircleOutlineRounded';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import CallSplitRoundedIcon from '@mui/icons-material/CallSplitRounded';

const defaultStatuses = [
  { StatusId: 1, Status: 'Pending' },
  { StatusId: 2, Status: 'In Progress' },
  { StatusId: 3, Status: 'Completed' },
];

const normalizeSearchText = (value) => String(value || '').toLowerCase().trim();

const filterCatalogOptions = (options, { inputValue }) => {
  const searchTerms = normalizeSearchText(inputValue).split(/\s+/).filter(Boolean);

  if (!searchTerms.length) return options;

  return options.filter((option) => {
    const words = normalizeSearchText(option.label).split(/\s+/).filter(Boolean);
    return searchTerms.every((term) => words.some((word) => word.startsWith(term)));
  });
};

function getTodayDate() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

function getDateOffset(dateValue, offset) {
  const [year, month, day] = dateValue.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function OrderItemsManager({ order, open, onClose, onRefresh, initialTab = 0 }) {
  const [items, setItems] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [statuses, setStatuses] = useState(defaultStatuses);
  const [selectedItem, setSelectedItem] = useState(null);
  const [bags, setBags] = useState('');
  const [kgs, setKgs] = useState('26');
  const [rate, setRate] = useState('');
  const [condition, setCondition] = useState('100');
  const [statusId, setStatusId] = useState('1');
  const [notes, setNotes] = useState('');
  const [editItemId, setEditItemId] = useState(null);
  const [splitItem, setSplitItem] = useState(null);
  const [splitBags, setSplitBags] = useState('');
  const [splitSaving, setSplitSaving] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState([]);
  const [movingItems, setMovingItems] = useState(false);
  const [activeTab, setActiveTab] = useState(0);
  const [deliveryDate, setDeliveryDate] = useState(getTodayDate);
  const [deliveries, setDeliveries] = useState([]);
  const [selectedDeliveryId, setSelectedDeliveryId] = useState('');
  const [selectedDeliveryItemIds, setSelectedDeliveryItemIds] = useState([]);
  const [selectedDeliveredItemIds, setSelectedDeliveredItemIds] = useState([]);
  const [markingItemsNotDelivered, setMarkingItemsNotDelivered] = useState(false);
  const [addVehicleDialogOpen, setAddVehicleDialogOpen] = useState(false);
  const [newVehicleNumber, setNewVehicleNumber] = useState('');
  const [creatingVehicle, setCreatingVehicle] = useState(false);
  const [loadingDeliveries, setLoadingDeliveries] = useState(false);
  const [savingDeliveryItems, setSavingDeliveryItems] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [loading, setLoading] = useState(false);
  const itemInputRef = useRef(null);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('jwtToken');
    return {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const loadCatalog = async () => {
    try {
      const response = await fetch(`${apiBase}/api/items`, { headers: getAuthHeaders() });
      const data = await response.json();
      const formatted = (Array.isArray(data) ? data : []).map((item) => ({
        id: item.ItemId,
        label: `${item.Name || ''}${item.Brand ? ` ${item.Brand}` : ''}`.trim(),
        kgs: item.Kgs,
        rate: item.Rate,
      }));
      setCatalog(formatted);
    } catch (error) {
      console.error('Unable to load catalog', error);
      setCatalog([]);
    }
  };

  const loadItems = async () => {
    if (!order?.OrderId) return;
    setLoading(true);
    try {
      const response = await fetch(`${apiBase}/api/orders/${order.OrderId}/items`, { headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load order items.');
      const orderItems = Array.isArray(data) ? data : [];
      setItems(orderItems);
      setSelectedItemIds((selectedIds) => selectedIds.filter((id) =>
        orderItems.some((item) =>
          String(item.OrderItemId) === String(id) && !item.DeliveryId
        )
      ));
      setSelectedDeliveredItemIds((selectedIds) => selectedIds.filter((id) =>
        orderItems.some((item) =>
          String(item.OrderItemId) === String(id) && (item.DeliveryId || Number(item.DeliveryStatus) === 3)
        )
      ));
    } catch (error) {
      console.error('Unable to load order items', error);
      setSnackbar({ open: true, message: 'Unable to load order items.', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadCatalog();
      loadItems();
      setActiveTab(initialTab);
    }
  }, [open, order?.OrderId, initialTab]);

  useEffect(() => {
    if (!open || activeTab !== 1 || !deliveryDate) return undefined;
    let cancelled = false;

    const loadDeliveries = async () => {
      setLoadingDeliveries(true);
      try {
        const response = await fetch(
          `${apiBase}/api/deliveries?date=${encodeURIComponent(deliveryDate)}`,
          { headers: getAuthHeaders() }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to load vehicles.');
        if (cancelled) return;

        const availableDeliveries = Array.isArray(data) ? data : [];
        setDeliveries(availableDeliveries);
        setSelectedDeliveryId((currentId) =>
          availableDeliveries.some((delivery) => String(delivery.Id) === String(currentId))
            ? currentId
            : ''
        );
      } catch (error) {
        if (!cancelled) {
          setDeliveries([]);
          setSelectedDeliveryId('');
          setSnackbar({ open: true, message: error.message || 'Unable to load vehicles.', severity: 'error' });
        }
      } finally {
        if (!cancelled) setLoadingDeliveries(false);
      }
    };

    loadDeliveries();
    return () => {
      cancelled = true;
    };
  }, [open, activeTab, deliveryDate]);

  useEffect(() => {
    setSelectedDeliveredItemIds([]);
  }, [order?.OrderId]);

  useEffect(() => {
    if (open && itemInputRef.current) {
      itemInputRef.current.focus();
    }
  }, [open, selectedItem]);

  const itemLookup = useMemo(() => {
    return catalog.reduce((acc, item) => {
      acc[item.id] = item.label;
      return acc;
    }, {});
  }, [catalog]);

  const enteredQuintals = (Number(bags) || 0) * (Number(kgs) || 0) / 100;
  const enteredAmount = enteredQuintals * (Number(rate) || 0);
  const formatQuintals = (value) => Number(value || 0).toFixed(2);
  const getItemQuintals = (item) => Number(item.Bags || 0) * Number(item.Kgs || 0) / 100;
  const getItemTotal = (item) => getItemQuintals(item) * Number(item.Rate || 0);
  const manageableItems = items.filter((item) => !item.DeliveryId);
  const totalQuintals = manageableItems.reduce((total, item) => total + getItemQuintals(item), 0);
  const totalAmount = manageableItems.reduce((total, item) => total + getItemTotal(item), 0);
  const formatAmount = (value) => Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const selectedDelivery = deliveries.find((delivery) => String(delivery.Id) === String(selectedDeliveryId));
  const selectedDeliveryIsComplete = Number(selectedDelivery?.Status) === 3 && Boolean(selectedDelivery?.HasAssignedItems);
  const toBeDeliveredItems = items.filter((item) => !item.DeliveryId && Number(item.DeliveryStatus) !== 3);
  const deliveryAssignedItems = items.filter((item) => Boolean(item.DeliveryId) || Number(item.DeliveryStatus) === 3);
  const toBeDeliveredQuintals = toBeDeliveredItems.reduce((total, item) => total + getItemQuintals(item), 0);
  const toBeDeliveredAmount = toBeDeliveredItems.reduce((total, item) => total + getItemTotal(item), 0);
  const deliveredQuintals = deliveryAssignedItems.reduce((total, item) => total + getItemQuintals(item), 0);
  const deliveredAmount = deliveryAssignedItems.reduce((total, item) => total + getItemTotal(item), 0);

  useEffect(() => {
    setSelectedDeliveryItemIds(toBeDeliveredItems.map((item) => item.OrderItemId));
  }, [order?.OrderId, selectedDeliveryId, items]);

  const resetForm = () => {
    setSelectedItem(null);
    setBags('');
    setKgs('26');
    setRate('');
    setCondition('100');
    setStatusId('1');
    setNotes('');
    setEditItemId(null);
  };

  useEffect(() => {
    if (!open) {
      resetForm();
      setSelectedItemIds([]);
    }
  }, [open]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!order?.OrderId || !selectedItem?.id) {
      setSnackbar({ open: true, message: 'Select an item before saving.', severity: 'warning' });
      return;
    }

    const payload = {
      ItemId: selectedItem.id,
      Bags: Number(bags || 0),
      Kgs: Number(kgs || 26),
      Rate: Number(rate || 0),
      Condition: Number(condition || 100),
      StatusId: Number(statusId || 1),
      Notes: notes,
    };

    try {
      const response = editItemId
        ? await fetch(`/orders/${order.OrderId}/items/edit/${editItemId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify(payload),
          })
        : await fetch(`/orders/${order.OrderId}/items/add`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify(payload),
          });

      const data = await response.json();
      if (!response.ok || data?.success === false || data?.error) {
        throw new Error(data?.error || 'Unable to save the order item.');
      }

      await loadItems();
      if (onRefresh) onRefresh();
      resetForm();
      setSnackbar({ open: true, message: editItemId ? 'Item updated.' : 'Item added.', severity: 'success' });
    } catch (error) {
      setSnackbar({ open: true, message: error.message, severity: 'error' });
    }
  };

  const handleEdit = (item) => {
    setEditItemId(item.OrderItemId);
    const matchingItem = catalog.find((catalogItem) => String(catalogItem.id) === String(item.ItemId));
    setSelectedItem(matchingItem || null);
    setBags(item.Bags || '');
    setKgs(item.Kgs || '26');
    setRate(item.Rate || '');
    setCondition(String(item.Condition ?? '100'));
    setStatusId(String(item.StatusId || 1));
    setNotes(item.Notes || '');
  };

  const handleDelete = async (item) => {
    if (!window.confirm('Delete this order item?')) return;

    try {
      const response = await fetch(`/orders/${order.OrderId}/items/delete/${item.OrderItemId}`, { method: 'POST', headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok || data?.success === false) throw new Error('Unable to delete the item.');
      await loadItems();
      if (onRefresh) onRefresh();
      setSnackbar({ open: true, message: 'Item deleted.', severity: 'success' });
    } catch (error) {
      setSnackbar({ open: true, message: error.message, severity: 'error' });
    }
  };

  const openSplitDialog = (item) => {
    setSplitItem(item);
    setSplitBags('');
  };

  const handleSplit = async (event) => {
    event.preventDefault();
    const bagsToSplit = Number(splitBags);
    const totalBags = Number(splitItem?.Bags);

    if (!Number.isInteger(bagsToSplit) || bagsToSplit <= 0 || bagsToSplit >= totalBags) {
      setSnackbar({ open: true, message: 'Enter a whole number of bags less than the row total.', severity: 'warning' });
      return;
    }

    setSplitSaving(true);
    try {
      const response = await fetch(`/orders/${order.OrderId}/items/split/${splitItem.OrderItemId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ splitBags: bagsToSplit }),
      });
      const data = await response.json();
      if (!response.ok || data?.success === false || data?.error) {
        throw new Error(data?.error || 'Unable to split the order item.');
      }

      await loadItems();
      if (onRefresh) onRefresh();
      setSplitItem(null);
      setSplitBags('');
      setSnackbar({ open: true, message: `Split ${bagsToSplit} bags into a new row.`, severity: 'success' });
    } catch (error) {
      setSnackbar({ open: true, message: error.message, severity: 'error' });
    } finally {
      setSplitSaving(false);
    }
  };

  const toggleItemSelection = (itemId) => {
    setSelectedItemIds((selectedIds) =>
      selectedIds.some((id) => String(id) === String(itemId))
        ? selectedIds.filter((id) => String(id) !== String(itemId))
        : [...selectedIds, itemId]
    );
  };

  const toggleDeliveryItemSelection = (itemId) => {
    const item = items.find((currentItem) => String(currentItem.OrderItemId) === String(itemId));
    if (item?.DeliveryId || Number(item?.DeliveryStatus) === 3 || selectedDeliveryIsComplete) return;

    setSelectedDeliveryItemIds((selectedIds) =>
      selectedIds.some((id) => String(id) === String(itemId))
        ? selectedIds.filter((id) => String(id) !== String(itemId))
        : [...selectedIds, itemId]
    );
  };

  const toggleDeliveredItemSelection = (itemId) => {
    setSelectedDeliveredItemIds((selectedIds) =>
      selectedIds.some((id) => String(id) === String(itemId))
        ? selectedIds.filter((id) => String(id) !== String(itemId))
        : [...selectedIds, itemId]
    );
  };

  const handleSelectAllDeliveredItems = (event) => {
    setSelectedDeliveredItemIds(
      event.target.checked ? deliveryAssignedItems.map((item) => item.OrderItemId) : []
    );
  };

  const handleMarkItemsNotDelivered = async () => {
    if (!order?.OrderId || !selectedDeliveredItemIds.length) return;
    const itemCount = selectedDeliveredItemIds.length;
    if (!window.confirm(`Mark ${itemCount} selected item${itemCount === 1 ? '' : 's'} as not delivered?`)) return;

    setMarkingItemsNotDelivered(true);
    try {
      const response = await fetch(`${apiBase}/api/orders/${order.OrderId}/items/delivery/unassign`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ OrderItemIds: selectedDeliveredItemIds.map(Number) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to mark items as not delivered.');

      await loadItems();
      if (onRefresh) await onRefresh();
      setSelectedDeliveredItemIds([]);
      setSnackbar({
        open: true,
        message: `${data.updated} item${data.updated === 1 ? '' : 's'} marked as not delivered.`,
        severity: 'success',
      });
    } catch (error) {
      setSnackbar({ open: true, message: error.message || 'Unable to mark items as not delivered.', severity: 'error' });
    } finally {
      setMarkingItemsNotDelivered(false);
    }
  };

  const handleCreateVehicle = async (event) => {
    event.preventDefault();
    const VehicleNumber = newVehicleNumber.trim();
    if (!deliveryDate || !VehicleNumber) return;

    setCreatingVehicle(true);
    try {
      const response = await fetch(`${apiBase}/api/deliveries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ DeliveryDate: deliveryDate, VehicleNumber, Status: 3 }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Unable to add vehicle.');
      if (!data.Id) throw new Error('Vehicle was created but its ID was not returned.');

      const newDelivery = {
        Id: data.Id,
        DeliveryDate: deliveryDate,
        VehicleNumber,
        Status: 3,
        HasAssignedItems: 0,
      };
      setDeliveries((currentDeliveries) => [
        newDelivery,
        ...currentDeliveries.filter((delivery) => String(delivery.Id) !== String(data.Id)),
      ]);
      setSelectedDeliveryId(String(data.Id));
      setAddVehicleDialogOpen(false);
      setNewVehicleNumber('');
      setSnackbar({ open: true, message: 'Vehicle added for this delivery date.', severity: 'success' });
    } catch (error) {
      setSnackbar({ open: true, message: error.message || 'Unable to add vehicle.', severity: 'error' });
    } finally {
      setCreatingVehicle(false);
    }
  };

  const changeDeliveryDate = (offset) => {
    if (!deliveryDate) return;
    setDeliveryDate(getDateOffset(deliveryDate, offset));
    setSelectedDeliveryId('');
    setDeliveries([]);
    setSelectedDeliveryItemIds([]);
  };

  const handleSaveDeliveryItems = async () => {
    if (!order?.OrderId || !selectedDeliveryId) return;
    if (selectedDeliveryIsComplete) {
      setSnackbar({ open: true, message: 'Items cannot be assigned to a delivered vehicle.', severity: 'warning' });
      return;
    }

    setSavingDeliveryItems(true);
    try {
      const response = await fetch(`${apiBase}/api/orders/${order.OrderId}/items/delivery`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          DeliveryId: Number(selectedDeliveryId),
          OrderItemIds: selectedDeliveryItemIds.map(Number),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to update delivery items.');

      const selectedIds = new Set(selectedDeliveryItemIds.map(String));
      setItems((currentItems) => currentItems.map((item) => {
        if (selectedIds.has(String(item.OrderItemId))) {
          return {
            ...item,
            DeliveryId: selectedDelivery.Id,
            DeliveryDate: selectedDelivery.DeliveryDate,
            VehicleNumber: selectedDelivery.VehicleNumber,
            DeliveryStatus: data.DeliveryStatus,
          };
        }
        return item;
      }));
      setDeliveries((currentDeliveries) => currentDeliveries.map((delivery) => (
        String(delivery.Id) === String(selectedDelivery.Id)
          ? { ...delivery, Status: data.DeliveryStatus, HasAssignedItems: data.updated ? 1 : delivery.HasAssignedItems }
          : delivery
      )));
      setSelectedDeliveryItemIds([]);
      setSnackbar({
        open: true,
        message: `${data.updated} item${data.updated === 1 ? '' : 's'} assigned to ${deliveries.find((delivery) => String(delivery.Id) === String(selectedDeliveryId))?.VehicleNumber || 'vehicle'}.`,
        severity: 'success',
      });
    } catch (error) {
      setSnackbar({ open: true, message: error.message || 'Unable to update delivery items.', severity: 'error' });
    } finally {
      setSavingDeliveryItems(false);
    }
  };

  const handleSelectAllItems = (event) => {
    setSelectedItemIds(event.target.checked ? manageableItems.map((item) => item.OrderItemId) : []);
  };

  const handleMoveSelectedItems = async () => {
    if (!order?.OrderId || selectedItemIds.length === 0) return;

    const itemCount = selectedItemIds.length;
    if (!window.confirm(`Move ${itemCount} selected item${itemCount === 1 ? '' : 's'} into a new order for the same shop on ${order.Date}?`)) {
      return;
    }

    setMovingItems(true);
    try {
      const response = await fetch(`/orders/${order.OrderId}/items/move-to-new-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ itemIds: selectedItemIds }),
      });
      const data = await response.json();
      if (!response.ok || data?.success === false || data?.error) {
        throw new Error(data?.error || 'Unable to create the new order.');
      }

      await loadItems();
      if (onRefresh) await onRefresh();
      setSelectedItemIds([]);
      setSnackbar({
        open: true,
        message: `Created order #${data.orderId} with ${itemCount} selected item${itemCount === 1 ? '' : 's'}.`,
        severity: 'success',
      });
    } catch (error) {
      setSnackbar({ open: true, message: error.message, severity: 'error' });
    } finally {
      setMovingItems(false);
    }
  };

  return (
    <>
      <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
        <DialogTitle>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Box>
              <Typography variant="h6">Order items</Typography>
              <Typography variant="subtitle1" fontWeight={600} color="text.primary">
                {order ? `Order #${order.OrderId} • ${order.ShopName || 'Shop'}` : 'Select an order'}
              </Typography>
            </Box>
            <Chip label={`${items.length} item${items.length === 1 ? '' : 's'}`} color="primary" variant="outlined" />
          </Stack>
        </DialogTitle>
        <DialogContent dividers>
          <Tabs value={activeTab} onChange={(_, value) => setActiveTab(value)} sx={{ mb: 2 }}>
            <Tab label="Manage items" />
            <Tab label="Assign delivery" />
          </Tabs>
          {activeTab === 0 && (
            <>
          <Box component="form" onSubmit={handleSubmit} sx={{ mb: 3 }}>
            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <Autocomplete
                  autoFocus
                  options={catalog}
                  value={selectedItem}
                  filterOptions={filterCatalogOptions}
                  getOptionLabel={(option) => option?.label || ''}
                  isOptionEqualToValue={(option, value) => option?.id === value?.id}
                  onChange={(_, value) => {
                    setSelectedItem(value);
                    if (!editItemId) {
                      setKgs(value ? String(value.kgs ?? 0) : '');
                      setRate(value ? String(value.rate ?? 0) : '');
                    }
                  }}
                  renderInput={(params) => <TextField {...params} inputRef={itemInputRef} label="Item" required />}
                />
              </Grid>
              <Grid item xs={12} md={2}>
                <TextField label="Bags" type="number" fullWidth value={bags} onChange={(event) => setBags(event.target.value)} required />
              </Grid>
              <Grid item xs={12} md={2}>
                <TextField label="Rate" type="number" fullWidth value={rate} onChange={(event) => setRate(event.target.value)} required />
              </Grid>
              <Grid item xs={12} md={2}>
                <TextField
                  label="Kgs"
                  type="number"
                  fullWidth
                  value={kgs}
                  onChange={(event) => setKgs(event.target.value)}
                  helperText={`Quintals: ${formatQuintals(enteredQuintals)}`}
                  required
                />
              </Grid>
              <Grid item xs={12} md={3}>
                <Stack direction="row" spacing={1.5} sx={{ height: '100%' }}>
                  <Button type="submit" variant="contained" startIcon={<AddCircleOutlineRoundedIcon />} sx={{ flex: 1 }}>
                    {editItemId ? 'Update item' : 'Add item'}
                  </Button>
                  <Button variant="outlined" onClick={resetForm} sx={{ flex: 1 }}>
                    Clear
                  </Button>
                </Stack>
              </Grid>
              <Grid item xs={12} md={2}>
                <TextField
                  label="Condition"
                  type="number"
                  fullWidth
                  value={condition}
                  onChange={(event) => setCondition(event.target.value)}
                  inputProps={{ min: 0 }}
                />
              </Grid>
              <Grid item xs={12} md={3}>
                <TextField label="Notes" fullWidth value={notes} onChange={(event) => setNotes(event.target.value)} />
              </Grid>
              <Grid item xs={12} md={2}>
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    Quintals
                  </Typography>
                  <Typography variant="h5" fontWeight={700} color="primary.main">
                    {formatQuintals(enteredQuintals)}
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={12} md={2}>
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    Total amount
                  </Typography>
                  <Typography variant="h5" fontWeight={700} color="success.main">
                    ₹{formatAmount(enteredAmount)}
                  </Typography>
                </Box>
              </Grid>
            </Grid>
          </Box>

          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.5 }}>
            <Typography variant="h6" fontWeight={700}>
              Current items
            </Typography>
            <Button
              variant="contained"
              onClick={handleMoveSelectedItems}
              disabled={!selectedItemIds.length || movingItems || loading}
            >
              {movingItems ? 'Creating order…' : `Create new order${selectedItemIds.length ? ` (${selectedItemIds.length})` : ''}`}
            </Button>
          </Stack>

          {loading ? (
            <Typography color="text.secondary">Loading items…</Typography>
          ) : manageableItems.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 1, textAlign: 'center', color: 'text.secondary' }}>
              {items.length > 0 ? 'All items in this order have been delivered.' : 'No items have been added to this order yet.'}
            </Paper>
          ) : (
            <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 360 }}>
              <Table
                size="small"
                stickyHeader
                sx={{
                  minWidth: 760,
                  '& .MuiTableCell-head': {
                    color: 'success.dark',
                    fontWeight: 700,
                  },
                }}
              >
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox">
                      <Checkbox
                        checked={manageableItems.length > 0 && selectedItemIds.length === manageableItems.length}
                        indeterminate={selectedItemIds.length > 0 && selectedItemIds.length < manageableItems.length}
                        onChange={handleSelectAllItems}
                        inputProps={{ 'aria-label': 'Select all order items' }}
                      />
                    </TableCell>
                    <TableCell>Item</TableCell>
                    <TableCell align="right">Bags</TableCell>
                    <TableCell align="right">Kgs</TableCell>
                    <TableCell align="right">Quintals</TableCell>
                    <TableCell align="right">Rate</TableCell>
                    <TableCell align="right">Amount</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {manageableItems.map((item) => (
                    <TableRow
                      key={item.OrderItemId}
                      hover
                      selected={selectedItemIds.some((id) => String(id) === String(item.OrderItemId))}
                    >
                      <TableCell padding="checkbox">
                        <Checkbox
                          checked={selectedItemIds.some((id) => String(id) === String(item.OrderItemId))}
                          onChange={() => toggleItemSelection(item.OrderItemId)}
                          inputProps={{ 'aria-label': `Select ${itemLookup[item.ItemId] || `item ${item.OrderItemId}`}` }}
                        />
                      </TableCell>
                      <TableCell>
                        <Typography fontWeight={600}>
                          {itemLookup[item.ItemId] || `Item #${item.ItemId}`}
                        </Typography>
                        {item.Notes ? (
                          <Typography variant="caption" color="text.secondary">
                            {item.Notes}
                          </Typography>
                        ) : null}
                      </TableCell>
                      <TableCell align="right" sx={{ color: 'success.dark', fontWeight: 700 }}>
                        {item.Bags}
                      </TableCell>
                      <TableCell align="right">{item.Kgs}</TableCell>
                      <TableCell align="right">{formatQuintals(getItemQuintals(item))}</TableCell>
                      <TableCell align="right" sx={{ color: 'success.dark', fontWeight: 700 }}>
                        {item.Rate}
                      </TableCell>
                      <TableCell align="right">₹{formatAmount(getItemTotal(item))}</TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Tooltip title="Split bags into a new row">
                          <span>
                            <IconButton
                              color="secondary"
                              onClick={() => openSplitDialog(item)}
                              aria-label={`Split bags for ${itemLookup[item.ItemId] || `item ${item.OrderItemId}`}`}
                              size="small"
                              disabled={Number(item.Bags) <= 1}
                            >
                              <CallSplitRoundedIcon fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                        <Tooltip title="Edit item">
                          <IconButton color="primary" onClick={() => handleEdit(item)} aria-label="Edit item" size="small">
                            <EditRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete item">
                          <IconButton color="error" onClick={() => handleDelete(item)} aria-label="Delete item" size="small">
                            <DeleteOutlineRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow sx={{ '& td': { fontWeight: 700, bgcolor: 'action.hover' } }}>
                    <TableCell colSpan={4}>Total</TableCell>
                    <TableCell align="right">{formatQuintals(totalQuintals)}</TableCell>
                    <TableCell />
                    <TableCell align="right">₹{formatAmount(totalAmount)}</TableCell>
                    <TableCell />
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>
          )}
            </>
          )}
          {activeTab === 1 && (
            <Stack spacing={2}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: 'minmax(240px, 280px) minmax(180px, 240px) auto' },
                  gap: 1.5,
                  alignItems: 'center',
                  width: '100%',
                  maxWidth: 760,
                }}
              >
                <Stack direction="row" spacing={0.5} alignItems="center">
                  <IconButton
                    size="small"
                    aria-label="Previous delivery date"
                    onClick={() => changeDeliveryDate(-1)}
                    disabled={!deliveryDate}
                  >
                    <ChevronLeftRoundedIcon />
                  </IconButton>
                  <TextField
                    label="Delivery date"
                    type="date"
                    value={deliveryDate}
                    onChange={(event) => {
                      const nextDate = event.target.value;
                      if (nextDate !== deliveryDate) {
                        setDeliveryDate(nextDate);
                        setSelectedDeliveryId('');
                        setDeliveries([]);
                        setSelectedDeliveryItemIds([]);
                      }
                    }}
                    InputLabelProps={{ shrink: true }}
                    required
                    sx={{ flex: 1, minWidth: 0 }}
                  />
                  <IconButton
                    size="small"
                    aria-label="Next delivery date"
                    onClick={() => changeDeliveryDate(1)}
                    disabled={!deliveryDate}
                  >
                    <ChevronRightRoundedIcon />
                  </IconButton>
                </Stack>
                <FormControl disabled={!deliveryDate || loadingDeliveries}>
                  <InputLabel id="order-delivery-vehicle-label">Vehicle</InputLabel>
                  <Select
                    labelId="order-delivery-vehicle-label"
                    label="Vehicle"
                    value={selectedDeliveryId}
                    onChange={(event) => setSelectedDeliveryId(event.target.value)}
                  >
                    {deliveries.map((delivery) => (
                      <MenuItem key={delivery.Id} value={String(delivery.Id)}>
                        {delivery.VehicleNumber}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <Button
                  variant="outlined"
                  startIcon={<AddCircleOutlineRoundedIcon />}
                  onClick={() => {
                    setNewVehicleNumber('');
                    setAddVehicleDialogOpen(true);
                  }}
                  disabled={!deliveryDate || loadingDeliveries || creatingVehicle}
                  sx={{ minHeight: 56, whiteSpace: 'nowrap', justifySelf: { xs: 'stretch', sm: 'start' } }}
                >
                  Add vehicle
                </Button>
              </Box>

              {loadingDeliveries && (
                <Stack direction="row" spacing={1} alignItems="center">
                  <CircularProgress size={18} />
                  <Typography variant="body2" color="text.secondary">Loading vehicles…</Typography>
                </Stack>
              )}
              {!loadingDeliveries && deliveryDate && deliveries.length === 0 && (
                <Alert severity="info">No vehicles are registered for this date.</Alert>
              )}
              <>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                    <Box>
                      <Typography variant="h6" fontWeight={700}>To be delivered</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {selectedDeliveryId
                          ? `Select items to assign to ${selectedDelivery?.VehicleNumber}.`
                          : 'Items remain visible with their current delivery details.'}
                      </Typography>
                    </Box>
                    {toBeDeliveredItems.length > 0 && (
                      <Button
                        variant="contained"
                        onClick={handleSaveDeliveryItems}
                        disabled={!selectedDeliveryId || selectedDeliveryIsComplete || savingDeliveryItems || loading}
                      >
                        {savingDeliveryItems ? 'Saving…' : `Save selection (${selectedDeliveryItemIds.length})`}
                      </Button>
                    )}
                  </Stack>
                  {selectedDeliveryIsComplete && (
                    <Alert severity="info" sx={{ mb: 2 }}>This vehicle is delivered. Its item assignments cannot be changed.</Alert>
                  )}
                  {toBeDeliveredItems.length === 0 ? (
                    <Paper variant="outlined" sx={{ p: 2, textAlign: 'center', color: 'text.secondary' }}>
                      No items are waiting for delivery.
                    </Paper>
                  ) : (
                    <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 360 }}>
                      <Table size="small" stickyHeader sx={{ minWidth: 760 }}>
                        <TableHead>
                          <TableRow>
                            <TableCell padding="checkbox">
                              <Checkbox
                                checked={toBeDeliveredItems.length > 0 && selectedDeliveryItemIds.length === toBeDeliveredItems.length}
                                indeterminate={selectedDeliveryItemIds.length > 0 && selectedDeliveryItemIds.length < toBeDeliveredItems.length}
                                disabled={!selectedDeliveryId || selectedDeliveryIsComplete}
                                onChange={(event) => setSelectedDeliveryItemIds(
                                  event.target.checked ? toBeDeliveredItems.map((item) => item.OrderItemId) : []
                                )}
                                inputProps={{ 'aria-label': 'Select all items to be delivered' }}
                              />
                            </TableCell>
                            <TableCell>Item</TableCell>
                            <TableCell align="right">Bags</TableCell>
                            <TableCell align="right">Kgs</TableCell>
                            <TableCell align="right">Rate</TableCell>
                            <TableCell align="right">Quintals</TableCell>
                            <TableCell align="right">Amount</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {toBeDeliveredItems.map((item) => {
                            const isSelected = selectedDeliveryItemIds.some((id) => String(id) === String(item.OrderItemId));
                            return (
                              <TableRow key={item.OrderItemId} hover selected={isSelected}>
                                <TableCell padding="checkbox">
                                  <Checkbox
                                    checked={isSelected}
                                    disabled={!selectedDeliveryId || selectedDeliveryIsComplete || savingDeliveryItems}
                                    onChange={() => toggleDeliveryItemSelection(item.OrderItemId)}
                                    inputProps={{ 'aria-label': `Assign ${itemLookup[item.ItemId] || `item ${item.OrderItemId}`} to selected vehicle` }}
                                  />
                                </TableCell>
                                <TableCell>{itemLookup[item.ItemId] || `Item #${item.ItemId}`}</TableCell>
                                <TableCell align="right">{item.Bags}</TableCell>
                                <TableCell align="right">{item.Kgs}</TableCell>
                                <TableCell align="right">{item.Rate}</TableCell>
                                <TableCell align="right">{formatQuintals(getItemQuintals(item))}</TableCell>
                                <TableCell align="right">₹{formatAmount(getItemTotal(item))}</TableCell>
                              </TableRow>
                            );
                          })}
                          <TableRow sx={{ '& td': { fontWeight: 700, bgcolor: 'action.hover' } }}>
                            <TableCell />
                            <TableCell>Total</TableCell>
                            <TableCell />
                            <TableCell />
                            <TableCell />
                            <TableCell align="right">{formatQuintals(toBeDeliveredQuintals)}</TableCell>
                            <TableCell align="right">₹{formatAmount(toBeDeliveredAmount)}</TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )}
                  <Box>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                      <Typography variant="h6" fontWeight={700}>Delivered</Typography>
                      {deliveryAssignedItems.length > 0 && (
                        <Button
                          variant="outlined"
                          color="warning"
                          onClick={handleMarkItemsNotDelivered}
                          disabled={!selectedDeliveredItemIds.length || markingItemsNotDelivered}
                        >
                          {markingItemsNotDelivered ? 'Updating…' : 'Not delivered'}
                        </Button>
                      )}
                    </Stack>
                    {deliveryAssignedItems.length === 0 ? (
                      <Paper variant="outlined" sx={{ p: 2, textAlign: 'center', color: 'text.secondary' }}>
                        No items have been assigned to a delivery.
                      </Paper>
                    ) : (
                      <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 360 }}>
                        <Table size="small" stickyHeader sx={{ minWidth: 900 }}>
                          <TableHead>
                            <TableRow>
                              <TableCell padding="checkbox">
                                <Checkbox
                                  checked={deliveryAssignedItems.length > 0 && selectedDeliveredItemIds.length === deliveryAssignedItems.length}
                                  indeterminate={selectedDeliveredItemIds.length > 0 && selectedDeliveredItemIds.length < deliveryAssignedItems.length}
                                  onChange={handleSelectAllDeliveredItems}
                                  disabled={markingItemsNotDelivered}
                                  inputProps={{ 'aria-label': 'Select all delivered items' }}
                                />
                              </TableCell>
                              <TableCell>Item</TableCell>
                              <TableCell align="right">Bags</TableCell>
                              <TableCell align="right">Kgs</TableCell>
                              <TableCell align="right">Rate</TableCell>
                              <TableCell align="right">Quintals</TableCell>
                              <TableCell align="right">Amount</TableCell>
                              <TableCell>Vehicle</TableCell>
                              <TableCell>Delivery date</TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {deliveryAssignedItems.map((item) => {
                              const isSelected = selectedDeliveredItemIds.some((id) => String(id) === String(item.OrderItemId));
                              return (
                                <TableRow key={item.OrderItemId}>
                                  <TableCell padding="checkbox">
                                    <Checkbox
                                      checked={isSelected}
                                      disabled={markingItemsNotDelivered}
                                      onChange={() => toggleDeliveredItemSelection(item.OrderItemId)}
                                      inputProps={{ 'aria-label': `Select ${itemLookup[item.ItemId] || `item ${item.OrderItemId}`} as delivered` }}
                                    />
                                  </TableCell>
                                  <TableCell>{itemLookup[item.ItemId] || `Item #${item.OrderItemId}`}</TableCell>
                                  <TableCell align="right">{item.Bags}</TableCell>
                                  <TableCell align="right">{item.Kgs}</TableCell>
                                  <TableCell align="right">{item.Rate}</TableCell>
                                  <TableCell align="right">{formatQuintals(getItemQuintals(item))}</TableCell>
                                  <TableCell align="right">₹{formatAmount(getItemTotal(item))}</TableCell>
                                  <TableCell>{item.VehicleNumber || '—'}</TableCell>
                                  <TableCell>{item.DeliveryDate || '—'}</TableCell>
                                </TableRow>
                              );
                            })}
                            <TableRow sx={{ '& td': { fontWeight: 700, bgcolor: 'action.hover' } }}>
                              <TableCell />
                              <TableCell>Total</TableCell>
                              <TableCell />
                              <TableCell />
                              <TableCell />
                              <TableCell align="right">{formatQuintals(deliveredQuintals)}</TableCell>
                              <TableCell align="right">₹{formatAmount(deliveredAmount)}</TableCell>
                              <TableCell />
                              <TableCell />
                            </TableRow>
                          </TableBody>
                        </Table>
                      </TableContainer>
                    )}
                  </Box>
              </>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Close</Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={addVehicleDialogOpen}
        onClose={() => !creatingVehicle && setAddVehicleDialogOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <Box component="form" onSubmit={handleCreateVehicle}>
          <DialogTitle>Add vehicle</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField
                label="Delivery date"
                type="date"
                value={deliveryDate}
                InputLabelProps={{ shrink: true }}
                InputProps={{ readOnly: true }}
                fullWidth
              />
              <TextField
                autoFocus
                label="Vehicle number"
                value={newVehicleNumber}
                onChange={(event) => setNewVehicleNumber(event.target.value)}
                required
                fullWidth
                disabled={creatingVehicle}
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setAddVehicleDialogOpen(false)} disabled={creatingVehicle}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={creatingVehicle || !newVehicleNumber.trim()}>
              {creatingVehicle ? 'Adding…' : 'Add vehicle'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <Dialog
        open={Boolean(splitItem)}
        onClose={() => {
          if (!splitSaving) setSplitItem(null);
        }}
        maxWidth="xs"
        fullWidth
      >
        <Box component="form" onSubmit={handleSplit}>
          <DialogTitle>Split item bags</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Current row: {splitItem?.Bags || 0} bags. Enter the amount to move to a new row.
            </Typography>
            <TextField
              autoFocus
              label="Bags to split off"
              type="number"
              fullWidth
              required
              value={splitBags}
              onChange={(event) => setSplitBags(event.target.value)}
              inputProps={{ min: 1, max: Math.max(0, Number(splitItem?.Bags || 0) - 1), step: 1 }}
              helperText={`Remaining on this row: ${Math.max(0, Number(splitItem?.Bags || 0) - (Number(splitBags) || 0))} bags`}
              disabled={splitSaving}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setSplitItem(null)} disabled={splitSaving}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={splitSaving || !splitBags}>
              {splitSaving ? 'Splitting…' : 'Split bags'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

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
    </>
  );
}

export default OrderItemsManager;
