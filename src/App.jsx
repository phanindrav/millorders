import React, { useEffect, useMemo, useState } from 'react';
import apiBase from './apiBase';
import {
  AppBar,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Container,
  Grid,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Toolbar,
  TextField,
  Typography,
} from '@mui/material';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import GroupRoundedIcon from '@mui/icons-material/GroupRounded';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import SidebarNavigation from './components/SidebarNavigation';
import StatCard from './components/StatCard';
import DataTable from './components/DataTable';
import OrdersPanel from './components/OrdersPanel';
import DeliveredOrdersPanel from './components/DeliveredOrdersPanel';
import DeliveriesPanel from './components/DeliveriesPanel';
import ShopsPanel from './components/ShopsPanel';
import AgentsPanel from './components/AgentsPanel';
import ItemsPanel from './components/ItemsPanel';
import BagsPanel from './components/BagsPanel';
import ReportsPanel from './components/ReportsPanel';
import LoginPage from './components/LoginPage';

const api = {
  agents: `${apiBase}/api/agents`,
  shops: `${apiBase}/api/shops`,
  items: `${apiBase}/api/items`,
  orders: `${apiBase}/api/orders/1`,
  riceSummary: `${apiBase}/api/ricesummary`,
  brandSummary: `${apiBase}/api/brandsummary`,
  agentSummary: `${apiBase}/api/agentSummary`,
};

function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatOrderSummaryTimestamp(date) {
  const day = date.getDate();
  const suffix = day % 100 >= 11 && day % 100 <= 13
    ? 'th'
    : ({ 1: 'st', 2: 'nd', 3: 'rd' }[day % 10] || 'th');
  const hours = String(date.getHours() % 12 || 12).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const period = date.getHours() >= 12 ? 'pm' : 'am';

  return `${day}${suffix} ${date.toLocaleString('en-US', { month: 'short' })}, ${String(date.getFullYear()).slice(-2)} - ${hours}:${minutes} ${period}`;
}

function App() {
  const [agents, setAgents] = useState([]);
  const [shops, setShops] = useState([]);
  const [items, setItems] = useState([]);
  const [orders, setOrders] = useState([]);
  const [riceSummary, setRiceSummary] = useState([]);
  const [brandSummary, setBrandSummary] = useState([]);
  const [agentSummary, setAgentSummary] = useState([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState('overview');
  const [overviewRefreshKey, setOverviewRefreshKey] = useState(0);
  const [agentSearch, setAgentSearch] = useState('');
  const [auth, setAuth] = useState(() => {
    const token = localStorage.getItem('jwtToken');
    const user = localStorage.getItem('authUser');
    return token && user ? { token, user: JSON.parse(user) } : null;
  });

  useEffect(() => {
    if (!auth?.token) {
      setLoading(false);
      return;
    }

    const loadData = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem('jwtToken');
        const [agentsResponse, shopsResponse, itemsResponse, ordersResponse, riceSummaryResponse, brandSummaryResponse, agentSummaryResponse] = await Promise.all([
          fetch(api.agents, { headers: token ? { Authorization: `Bearer ${token}` } : {} }),
          fetch(api.shops, { headers: token ? { Authorization: `Bearer ${token}` } : {} }),
          fetch(api.items, { headers: token ? { Authorization: `Bearer ${token}` } : {} }),
          fetch(api.orders, { headers: token ? { Authorization: `Bearer ${token}` } : {} }),
          fetch(api.riceSummary, { headers: token ? { Authorization: `Bearer ${token}` } : {} }),
          fetch(api.brandSummary, { headers: token ? { Authorization: `Bearer ${token}` } : {} }),
          fetch(api.agentSummary, { headers: token ? { Authorization: `Bearer ${token}` } : {} }),
        ]);

        const [agentsData, shopsData, itemsData, ordersData, riceSummaryData, brandSummaryData, agentSummaryData] = await Promise.all([
          agentsResponse.json(),
          shopsResponse.json(),
          itemsResponse.json(),
          ordersResponse.json(),
          riceSummaryResponse.json(),
          brandSummaryResponse.json(),
          agentSummaryResponse.json()
        ]);

        setAgents(agentsData || []);
        setShops(shopsData || []);
        setItems(itemsData || []);
        setOrders(ordersData || []);
        setRiceSummary(
          (riceSummaryData || []).sort((a, b) => Number(b.Quintals || 0) - Number(a.Quintals || 0))
        );
        setBrandSummary(
          (brandSummaryData || []).sort((a, b) => Number(b.Quintals || 0) - Number(a.Quintals || 0))
        );
        setAgentSummary(agentSummaryData || []);
      } catch (error) {
        console.error('Failed to load dashboard data', error);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [auth?.token, overviewRefreshKey]);

  const summaryCards = useMemo(
    () => [
      { title: 'Active Agents', value: agents.length, subtitle: 'Business partners', icon: GroupRoundedIcon, color: 'primary' },
      { title: 'Registered Shops', value: shops.length, subtitle: 'Distribution points', icon: StorefrontRoundedIcon, color: 'secondary' },
      { title: 'Inventory Items', value: items.length, subtitle: 'Rice and brands', icon: Inventory2RoundedIcon, color: 'success' },
      { title: 'Pending Orders', value: orders.length, subtitle: 'Need dispatch', icon: ReceiptLongRoundedIcon, color: 'warning' },
    ],
    [agents.length, shops.length, items.length, orders.length]
  );

  const recentOrders = useMemo(
    () =>
      orders.slice(0, 6).map((order, index) => ({
        id: order.OrderId || index,
        agent: order.AgentName || '—',
        shop: order.ShopName || '—',
        place: order.Place || '—',
        items: order.Items || '—',
        amount: order.TotalAmount ? `₹${order.TotalAmount}` : '—',
      }))
    [orders]
  );

  const handleLogin = (user, token) => {
    localStorage.setItem('jwtToken', token);
    localStorage.setItem('authUser', JSON.stringify(user));
    setAuth({ token, user });
  };

  const handleLogout = () => {
    localStorage.removeItem('jwtToken');
    localStorage.removeItem('authUser');
    setAuth(null);
  };

  const handleNavigate = (view) => {
    setActiveView(view);
    if (view === 'overview') {
      setOverviewRefreshKey((currentKey) => currentKey + 1);
    }
  };

  if (!auth?.token) {
    return <LoginPage onSuccess={handleLogin} />;
  }

  const totalQuintals = riceSummary.reduce(
    (sum, row) => sum + Number(row.Quintals || 0),
    0
  );

  const filteredAgentSummary = useMemo(() => {
    const searchTerm = agentSearch.trim().toLowerCase();
    if (!searchTerm) return agentSummary;

    return agentSummary.filter((agent) =>
      String(agent.agentName || '').toLowerCase().includes(searchTerm)
    );
  }, [agentSummary, agentSearch]);

  const groupedBrandSummary = useMemo(
    () =>
      brandSummary.map((item) => {
        const brandGroups = [];
        const groupsByName = new Map();

        item.brands.forEach((brand) => {
          const brandName = brand.BrandName || '—';
          let group = groupsByName.get(brandName);

          if (!group) {
            group = { brandName, rows: [] };
            groupsByName.set(brandName, group);
            brandGroups.push(group);
          }

          group.rows.push(brand);
        });

        return { ...item, brandGroups };
      }),
    [brandSummary]
  );

  const handleSendBrandSummaryWhatsApp = () => {
    const itemLines = groupedBrandSummary.flatMap((item) => [
      `*${item.ItemName || '—'} : ${formatNumber(item.Quintals)} Qtls*`,
      ...item.brandGroups.flatMap((group) => [
        `  *${group.brandName}:*`,
        ...group.rows.map((row) => `     ${row.Kgs} kgs : ${row.Bags}`),
      ]),
      '',
    ]);
    const message = [
      '*Order List Summary*',
      formatOrderSummaryTimestamp(new Date()),
      '',
      ...(itemLines.length ? itemLines : ['No pending orders'])
    ].join('\n');

    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
  };

  const groupedAgentSummary = useMemo(
    () =>
      [...filteredAgentSummary]
        .sort((firstAgent, secondAgent) => Number(secondAgent.quintals || 0) - Number(firstAgent.quintals || 0))
        .map((agent) => ({
          ...agent,
          rice: [...agent.rice]
            .sort((firstRice, secondRice) => Number(secondRice.quintals || 0) - Number(firstRice.quintals || 0))
            .map((rice) => {
              const brandGroups = [];
              const groupsByName = new Map();

              rice.brands.forEach((brand) => {
                const brandName = brand.brandName || '—';
                let group = groupsByName.get(brandName);

                if (!group) {
                  group = { brandName, rows: [] };
                  groupsByName.set(brandName, group);
                  brandGroups.push(group);
                }

                group.rows.push(brand);
              });

              return { ...rice, brandGroups };
            }),
        })),
    [filteredAgentSummary]
  );

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <SidebarNavigation open={mobileOpen} onClose={() => setMobileOpen(false)} selectedView={activeView} onNavigate={handleNavigate} />
      <AppBar position="sticky" color="transparent" elevation={0} sx={{ borderBottom: '1px solid', borderColor: 'divider', bgcolor: 'rgba(255,255,255,0.9)', backdropFilter: 'blur(12px)' }}>
        <Toolbar sx={{ px: { xs: 2, md: 3 } }}>
          <IconButton edge="start" color="inherit" onClick={() => setMobileOpen(true)} sx={{ mr: 1, display: { lg: 'none' } }}>
            <MenuRoundedIcon />
          </IconButton>
          <Stack direction="row" alignItems="center" spacing={1.5} sx={{ flexGrow: 1 }}>
            <Avatar sx={{ bgcolor: 'primary.main' }}>
              <TrendingUpRoundedIcon />
            </Avatar>
            <Box>
              <Typography variant="h6">Krishna Prabhas Order Management System</Typography>
              <Typography variant="body2" color="text.secondary">Responsive operations dashboard</Typography>
            </Box>
          </Stack>
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" color="secondary" onClick={handleLogout}>
              Logout
            </Button>
            <Button variant={activeView === 'overview' ? 'contained' : 'outlined'} color="primary" onClick={() => handleNavigate('overview')}>
              Overview
            </Button>
            <Button variant={activeView === 'orders' ? 'contained' : 'outlined'} color="primary" onClick={() => setActiveView('orders')}>
              Orders
            </Button>
            <Button variant={activeView === 'delivered' ? 'contained' : 'outlined'} color="primary" onClick={() => setActiveView('delivered')}>
              Delivered
            </Button>
            <Button variant={activeView === 'deliveries' ? 'contained' : 'outlined'} color="primary" onClick={() => setActiveView('deliveries')}>
              Deliveries
            </Button>
            <Button variant={activeView === 'agents' ? 'contained' : 'outlined'} color="primary" onClick={() => setActiveView('agents')}>
              Agents
            </Button>
            <Button variant={activeView === 'shops' ? 'contained' : 'outlined'} color="primary" onClick={() => setActiveView('shops')}>
              Shops
            </Button>
            <Button variant={activeView === 'items' ? 'contained' : 'outlined'} color="primary" onClick={() => setActiveView('items')}>
              Items
            </Button>
            <Button variant={activeView === 'bags' ? 'contained' : 'outlined'} color="primary" onClick={() => setActiveView('bags')}>
              Bags
            </Button>
            <Button variant={activeView === 'reports' ? 'contained' : 'outlined'} color="primary" onClick={() => setActiveView('reports')}>
              Reports
            </Button>
          </Stack>
        </Toolbar>
      </AppBar>

      <Container maxWidth="xl" sx={{ py: { xs: 3, md: 4 } }}>
        {activeView === 'overview' ? (
          <Grid container spacing={2}>
            <Grid item xs={12} md={3}>
              <Card
                elevation={6}
                sx={{
                  borderRadius: 3,
                  overflow: "hidden",
                  transition: "0.3s",
                  "&:hover": {
                    transform: "translateY(-3px)",
                    boxShadow: 8,
                  },
                }}
              >
                {/* Header */}
                <Box
                  sx={{
                    bgcolor: "primary.main",
                    color: "white",
                    px: 3,
                    py: 2,
                  }}
                >
                  <Typography variant="h6" fontWeight="bold">
                    Item Order Summary
                  </Typography>

                  <Typography variant="body2" sx={{ opacity: 0.85 }}>
                    Aggregated pending order quantities
                  </Typography>
                </Box>

                <CardContent sx={{ p: 0 }}>
                  <TableContainer>
                    <Table size="small">

                      <TableHead>
                        <TableRow
                          sx={{
                            bgcolor: "grey.100",
                          }}
                        >
                          <TableCell sx={{ fontWeight: 700, fontSize: "1.1rem" }}>
                            Item
                          </TableCell>

                          <TableCell
                            align="right"
                            sx={{ fontWeight: 700, fontSize: "1.1rem" }}
                          >
                            Quintals
                          </TableCell>
                        </TableRow>
                      </TableHead>

                      <TableBody>
                        {riceSummary.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={2}
                              align="center"
                              sx={{
                                py: 5,
                                color: "text.secondary",
                              }}
                            >
                              No pending orders
                            </TableCell>
                          </TableRow>
                        ) : (
                          riceSummary.map((row, index) => (
                            <TableRow
                              key={index}
                              hover
                              sx={{
                                bgcolor:
                                  index % 2 === 0
                                    ? "background.default"
                                    : "grey.50",
                              }}
                            >
                              <TableCell sx={{ fontWeight: 500, fontSize: "1.1rem" }}>
                                {row.ItemName}
                              </TableCell>

                              <TableCell
                                align="right"
                                sx={{
                                  fontWeight: "bold",
                                  color: "primary.main",
                                  fontSize: "1.1rem",
                                }}
                              >
                                {formatNumber(row.Quintals)}
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                        <TableRow
                          sx={{
                            "& td": {
                              color: "green",
                              fontWeight: "bold",
                              fontSize: "1.1rem",
                            },
                          }}
                        >
                          <TableCell>Total</TableCell>
                          <TableCell align="right">
                            {formatNumber(totalQuintals)}
                          </TableCell>
                        </TableRow>
                      </TableBody>

                    </Table>
                  </TableContainer>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={3}>
              <Card
                elevation={6}
                sx={{
                  borderRadius: 3,
                  overflow: "hidden",
                  transition: "0.3s",
                  "&:hover": {
                    transform: "translateY(-3px)",
                    boxShadow: 8,
                  },
                }}
              >
                <Box
                  sx={{
                    bgcolor: "primary.main",
                    color: "white",
                    px: 3,
                    py: 2,
                  }}
                >
                  <Typography variant="h6" fontWeight="bold">
                    Agent Order Summary
                  </Typography>

                  <Typography variant="body2" sx={{ opacity: 0.85 }}>
                    Pending order totals by agent
                  </Typography>
                </Box>

                <CardContent sx={{ p: 0 }}>
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow sx={{ bgcolor: "grey.100" }}>
                          <TableCell sx={{ fontWeight: 700, fontSize: "1.1rem" }}>Agent</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700, fontSize: "1.1rem" }}>
                            Quintals
                          </TableCell>
                        </TableRow>
                      </TableHead>

                      <TableBody>
                        {groupedAgentSummary.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={2} align="center" sx={{ fontSize: "1.1rem" }}>
                              {agentSearch.trim() ? 'No agents match your search.' : 'No pending orders'}
                            </TableCell>
                          </TableRow>
                        ) : (
                          groupedAgentSummary.map((agent) => (
                            <TableRow key={agent.agentId} hover>
                              <TableCell sx={{ fontWeight: 500, fontSize: "1.1rem" }}>
                                {agent.agentName}
                              </TableCell>
                              <TableCell
                                align="right"
                                sx={{
                                  fontWeight: "bold",
                                  color: "primary.main",
                                  fontSize: "1.1rem",
                                }}
                              >
                                {formatNumber(agent.quintals)}
                              </TableCell>
                            </TableRow>
                          ))
                        )}

                        <TableRow
                          sx={{
                            "& td": {
                              fontWeight: "bold",
                              color: "green",
                              fontSize: "1.1rem",
                            },
                          }}
                        >
                          <TableCell>Grand Total</TableCell>
                          <TableCell align="right">
                            {formatNumber(
                              groupedAgentSummary.reduce(
                                (sum, agent) => sum + Number(agent.quintals || 0),
                                0
                              )
                            )}
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </TableContainer>
                </CardContent>
              </Card>
            </Grid>
             <Grid item xs={12} md={6}>
              <Card
                elevation={6}
                sx={{
                  borderRadius: 3,
                  overflow: "hidden",
                  transition: "0.3s",
                  "&:hover": {
                    transform: "translateY(-3px)",
                    boxShadow: 8,
                  },
                }}
              >
                {/* Header */}
                <Box
                  sx={{
                    bgcolor: "primary.main",
                    color: "white",
                    px: 3,
                    py: 2,
                  }}
                >
                  <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} spacing={1}>
                    <Box>
                      <Typography variant="h6" fontWeight="bold">
                        Item &amp; Brand Order Summary
                      </Typography>

                      <Typography variant="body2" sx={{ opacity: 0.85 }}>
                        Pending quantities by item and brand
                      </Typography>
                    </Box>
                    <Button variant="contained" color="success" onClick={handleSendBrandSummaryWhatsApp}>
                      Send WhatsApp
                    </Button>
                  </Stack>
                </Box>

                <CardContent sx={{ p: 0 }}>
                  <TableContainer>
                    <Table size="small">

                      <TableHead>
                        <TableRow
                          sx={{
                            bgcolor: "grey.100",
                          }}
                        >
                          <TableCell sx={{ fontWeight: 700, fontSize: "1.1rem" }}>
                            Item
                          </TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: "1.1rem" }}>
                            Brand
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{ fontWeight: 700, fontSize: "1.1rem" }}
                          >
                            Kgs
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{ fontWeight: 700, fontSize: "1.1rem" }}
                          >
                            Bags
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{ fontWeight: 700, fontSize: "1.1rem" }}
                          >
                            Quintals
                          </TableCell>
                        </TableRow>
                      </TableHead>

                     <TableBody>

                        {groupedBrandSummary.length === 0 ? (
                          <TableRow>
                              <TableCell colSpan={5} align="center" sx={{ fontSize: "1.1rem" }}>
                                  No pending orders
                              </TableCell>
                          </TableRow>
                      ) : (

                          groupedBrandSummary.map(item => {
                              const itemRowSpan = item.brandGroups.reduce(
                                (total, group) => total + group.rows.length,
                                0
                              );
                              let itemRowIndex = 0;

                              return item.brandGroups.flatMap((group) =>
                                group.rows.map((brand, index) => {
                                  const isFirstItemRow = itemRowIndex === 0;
                                  itemRowIndex += 1;

                                  return (
                                  <TableRow key={`${item.RiceId}-${group.brandName}-${brand.Kgs}-${index}`} hover>

                                      {isFirstItemRow && (
                                          <TableCell
                                              rowSpan={itemRowSpan}
                                              sx={{
                                                  fontWeight: "bold",
                                                  verticalAlign: "top",
                                                  bgcolor: "grey.100",
                                                  fontSize: "1.1rem",
                                              }}
                                          >
                                              <Typography fontWeight="bold" sx={{ fontSize: "1.1rem" }}>
                                                {item.ItemName}
                                              </Typography>

                                              <Typography
                                                color="primary.main"
                                                fontWeight="bold"
                                                sx={{ fontSize: "1.1rem" }}
                                              >
                                                Total: {formatNumber(item.Quintals)} Qtls
                                              </Typography>
  
                                          </TableCell>
                                      )}

                                        {index === 0 && (
                                          <TableCell rowSpan={group.rows.length} sx={{ verticalAlign: "top", fontSize: "1.1rem" }}>
                                          {group.brandName}
                                          </TableCell>
                                        )}
                                      <TableCell align="right" sx={{ fontSize: "1.1rem" }}>
                                          {brand.Kgs}
                                      </TableCell>

                                      <TableCell align="right" sx={{ fontSize: "1.1rem" }}>
                                          {brand.Bags}
                                      </TableCell>

                                      <TableCell align="right" sx={{ fontSize: "1.1rem" }}>
                                          {formatNumber(brand.Quintals)}
                                      </TableCell>

                                  </TableRow>
                                  );
                                })
                              );
                          })

                      )}

                      <TableRow
                          sx={{
                              "& td": {
                                  fontWeight: "bold",
                                  color: "green",
                                  fontSize: "1.1rem",
                              }
                          }}
                      >
                          <TableCell colSpan={4}>Total</TableCell>
                          <TableCell align="right">
                              {formatNumber(totalQuintals)}
                          </TableCell>
                      </TableRow>

                      </TableBody>

                    </Table>
                  </TableContainer>
                </CardContent>
              </Card>
              </Grid>
            <Box sx={{ p: 2 }}>
                    <TextField
                      label="Search agent name"
                      value={agentSearch}
                      onChange={(event) => setAgentSearch(event.target.value)}
                      size="small"
                      fullWidth
                    />
                  </Box>
            <Grid item xs={12}>
              <Card
                elevation={6}
                sx={{
                  borderRadius: 3,
                  overflow: "hidden",
                  transition: "0.3s",
                  "&:hover": {
                    transform: "translateY(-3px)",
                    boxShadow: 8,
                  },
                }}
              >
                {/* Header */}
                <Box
                  sx={{
                    bgcolor: "primary.main",
                    color: "white",
                    px: 3,
                    py: 2,
                  }}
                >
                  <Typography variant="h6" fontWeight="bold">
                    Agent Order Details
                  </Typography>

                  <Typography variant="body2" sx={{ opacity: 0.85 }}>
                    Pending orders by agent, rice, and brand
                  </Typography>
                </Box>

                <CardContent sx={{ p: 0 }}>
                  
                  <TableContainer>
                    <Table
                      size="small"
                      sx={{
                        "& .MuiTableCell-root, & .MuiTypography-root": {
                          fontSize: "1.1rem",
                        },
                      }}
                    >
                      <TableHead>
                        <TableRow sx={{ bgcolor: "grey.100" }}>
                          <TableCell sx={{ fontWeight: 700 }}>Agent</TableCell>
                          <TableCell sx={{ fontWeight: 700 }}>Rice</TableCell>
                          <TableCell sx={{ fontWeight: 700 }}>Brand</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>Kgs</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>Bags</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>Qtls</TableCell>
                        </TableRow>
                      </TableHead>

                      <TableBody>

                        {filteredAgentSummary.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={6} align="center">
                              {agentSearch.trim() ? 'No agents match your search.' : 'No pending orders'}
                            </TableCell>
                          </TableRow>
                        ) : (

                          groupedAgentSummary.map(agent => {

                            const agentRows = agent.rice.reduce(
                              (sum, rice) => sum + rice.brandGroups.reduce(
                                (riceRows, group) => riceRows + group.rows.length,
                                0
                              ),
                              0
                            );

                            let agentRendered = false;

                            return agent.rice.map(rice => {

                              let riceRendered = false;

                              return rice.brandGroups.flatMap((group) =>
                                group.rows.map((brand, index) => (

                                <TableRow
                                  key={`${agent.agentId}-${rice.riceId}-${group.brandName}-${brand.kgs}-${index}`}
                                  hover
                                >

                                  {!agentRendered && (
                                    <TableCell
                                      rowSpan={agentRows}
                                      sx={{
                                        bgcolor: "grey.100",
                                        verticalAlign: "top",
                                        fontWeight: "bold",
                                      }}
                                    >
                                      <Typography fontWeight="bold">
                                        {agent.agentName}
                                      </Typography>

                                      <Typography
                                        variant="caption"
                                        color="primary.main"
                                        fontWeight="bold"
                                      >
                                        Total : {formatNumber(agent.quintals)} Qtls
                                      </Typography>
                                    </TableCell>
                                  )}

                                  {!riceRendered && (
                                    <TableCell
                                      rowSpan={rice.brandGroups.reduce(
                                        (sum, brandGroup) => sum + brandGroup.rows.length,
                                        0
                                      )}
                                      sx={{
                                        bgcolor: "grey.50",
                                        verticalAlign: "top",
                                      }}
                                    >
                                      <Typography fontWeight="bold">
                                        {rice.riceType}
                                      </Typography>

                                      <Typography
                                        variant="caption"
                                        color="secondary.main"
                                      >
                                        {formatNumber(rice.quintals)} Qtls
                                      </Typography>
                                    </TableCell>
                                  )}

                                  {index === 0 && (
                                    <TableCell rowSpan={group.rows.length} sx={{ verticalAlign: 'top' }}>
                                      {group.brandName}
                                    </TableCell>
                                  )}

                                  <TableCell align="right">
                                    {brand.kgs}
                                  </TableCell>

                                  <TableCell align="right">
                                    {brand.bags}
                                  </TableCell>

                                  <TableCell align="right">
                                    {formatNumber(brand.quintals)}
                                  </TableCell>

                                  {(() => {
                                    agentRendered = true;
                                    riceRendered = true;
                                    return null;
                                  })()}

                                </TableRow>

                                ))
                              );

                            });

                          })

                        )}

                        <TableRow
                          sx={{
                            "& td": {
                              fontWeight: "bold",
                              color: "green",
                            },
                          }}
                        >
                          <TableCell colSpan={5}>
                            Grand Total
                          </TableCell>

                          <TableCell align="right">
                            {formatNumber(
                                groupedAgentSummary.reduce(
                                (sum, a) => sum + a.quintals,
                                0
                              )
                            )}
                          </TableCell>
                        </TableRow>

                      </TableBody>

                    </Table>
                  </TableContainer>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        ) : activeView === 'orders' ? (
          <OrdersPanel
            agents={agents}
            agentSummary={agentSummary}
            initialAgentId="all"
          />
        ) : activeView === 'delivered' ? (
          <DeliveredOrdersPanel />
        ) : activeView === 'deliveries' ? (
          <DeliveriesPanel />
        ) : activeView === 'agents' ? (
          <AgentsPanel />
        ) : activeView === 'items' ? (
          <ItemsPanel />
        ) : activeView === 'bags' ? (
          <BagsPanel />
        ) : activeView === 'reports' ? (
          <ReportsPanel />
        ) : (
          <ShopsPanel />
        )}
      </Container>
    </Box>
  );
}

export default App;
