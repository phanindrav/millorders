import React, { useEffect, useState } from 'react';
import apiBase from '../apiBase';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import AddCircleOutlineRoundedIcon from '@mui/icons-material/AddCircleOutlineRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';

function BagsPanel() {
  const [bags, setBags] = useState([]);
  const [imageFiles, setImageFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingBag, setEditingBag] = useState(null);
  const [form, setForm] = useState({ BagName: '', BagPath: '' });
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  const getAuthHeaders = () => {
    const token = localStorage.getItem('jwtToken');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const readResponse = async (response, fallback) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || fallback);
    return data;
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [bagsResponse, imagesResponse] = await Promise.all([
        fetch(`${apiBase}/api/bags`, { headers: getAuthHeaders() }),
        fetch(`${apiBase}/api/bags/images`, { headers: getAuthHeaders() }),
      ]);
      const [bagsData, imagesData] = await Promise.all([
        readResponse(bagsResponse, 'Unable to load bags.'),
        readResponse(imagesResponse, 'Unable to load bag images.'),
      ]);
      setBags(Array.isArray(bagsData) ? bagsData : []);
      setImageFiles(Array.isArray(imagesData) ? imagesData : []);
    } catch (error) {
      setSnackbar({ open: true, message: error.message || 'Unable to load the bags catalog.', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreateDialog = () => {
    setEditingBag(null);
    setForm({ BagName: '', BagPath: '' });
    setDialogOpen(true);
  };

  const openEditDialog = (bag) => {
    setEditingBag(bag);
    setForm({ BagName: bag.BagName || '', BagPath: bag.BagPath || '' });
    setDialogOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch(
        `${apiBase}/api/bags${editingBag ? `/${editingBag.BagId}` : ''}`,
        {
          method: editingBag ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
          body: JSON.stringify({ BagName: form.BagName.trim(), BagPath: form.BagPath }),
        }
      );
      await readResponse(response, `Unable to ${editingBag ? 'update' : 'create'} bag.`);
      await loadData();
      setDialogOpen(false);
      setSnackbar({
        open: true,
        message: `Bag ${editingBag ? 'updated' : 'created'}.`,
        severity: 'success',
      });
    } catch (error) {
      setSnackbar({ open: true, message: error.message || 'Unable to save bag.', severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (bag) => {
    if (!window.confirm(`Delete bag "${bag.BagName}"?`)) return;
    try {
      const response = await fetch(`${apiBase}/api/bags/${bag.BagId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      await readResponse(response, 'Unable to delete bag.');
      await loadData();
      setSnackbar({ open: true, message: 'Bag deleted.', severity: 'success' });
    } catch (error) {
      setSnackbar({ open: true, message: error.message || 'Unable to delete bag.', severity: 'error' });
    }
  };

  const getImageUrl = (imagePath) =>
    `${apiBase}/${String(imagePath || '').split('/').map(encodeURIComponent).join('/')}`;

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'stretch', sm: 'center' }}
        spacing={2}
        sx={{ mb: 2 }}
      >
        <Box>
          <Typography variant="h5" fontWeight={700}>Bags catalog</Typography>
          <Typography variant="body2" color="text.secondary">
            Bag images are read from the public\bags folder.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button
            variant="outlined"
            startIcon={<RefreshRoundedIcon />}
            onClick={loadData}
            disabled={loading}
          >
            Refresh
          </Button>
          <Button
            variant="contained"
            startIcon={<AddCircleOutlineRoundedIcon />}
            onClick={openCreateDialog}
          >
            Add bag
          </Button>
        </Stack>
      </Stack>

      {imageFiles.length === 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Add JPG, PNG, GIF, or WebP images to the public\bags folder, then refresh the catalog.
        </Alert>
      )}

      <Card>
        <CardContent>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Bag ID</TableCell>
                  <TableCell>Bag name</TableCell>
                  <TableCell>Bag image</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {bags.map((bag) => (
                  <TableRow key={bag.BagId} hover>
                    <TableCell>{bag.BagId}</TableCell>
                    <TableCell>{bag.BagName}</TableCell>
                    <TableCell>
                      {bag.BagPath ? (
                        <Box
                          component="img"
                          src={getImageUrl(bag.BagPath)}
                          alt={bag.BagName}
                          sx={{ width: 96, height: 72, objectFit: 'contain', borderRadius: 1 }}
                        />
                      ) : '—'}
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        aria-label={`Edit ${bag.BagName}`}
                        startIcon={<EditRoundedIcon />}
                        onClick={() => openEditDialog(bag)}
                      >
                        Edit
                      </Button>
                      <Button
                        aria-label={`Delete ${bag.BagName}`}
                        color="error"
                        startIcon={<DeleteOutlineRoundedIcon />}
                        onClick={() => handleDelete(bag)}
                      >
                        Delete
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {!loading && bags.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} align="center">
                      No bags in the catalog.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onClose={() => !saving && setDialogOpen(false)} fullWidth maxWidth="sm">
        <Box component="form" onSubmit={handleSubmit}>
          <DialogTitle>{editingBag ? 'Edit bag' : 'Add bag'}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField
                label="Bag name"
                value={form.BagName}
                onChange={(event) => setForm((current) => ({ ...current, BagName: event.target.value }))}
                required
                autoFocus
                fullWidth
              />
              <FormControl fullWidth required>
                <InputLabel id="bag-image-label">Bag image</InputLabel>
                <Select
                  labelId="bag-image-label"
                  label="Bag image"
                  value={form.BagPath}
                  onChange={(event) => setForm((current) => ({ ...current, BagPath: event.target.value }))}
                >
                  {editingBag && form.BagPath && !imageFiles.some((file) => `bags/${file}` === form.BagPath) && (
                    <MenuItem value={form.BagPath}>
                      {form.BagPath.split('/').pop()} (not found in folder)
                    </MenuItem>
                  )}
                  {imageFiles.map((file) => (
                    <MenuItem key={file} value={`bags/${file}`}>
                      {file}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving || imageFiles.length === 0}>
              {saving ? 'Saving...' : editingBag ? 'Save changes' : 'Add bag'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((current) => ({ ...current, open: false }))}
      >
        <Alert
          severity={snackbar.severity}
          onClose={() => setSnackbar((current) => ({ ...current, open: false }))}
          variant="filled"
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}

export default BagsPanel;
