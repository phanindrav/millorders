const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const fs = require("fs");
const db = require("./database");
const path = require("path");

const app = express();
const PORT = 3000;
const JWT_SECRET = process.env.JWT_SECRET || "rice-mill-secret";
const BAG_IMAGES_DIRECTORY = path.join(__dirname, "public", "bags");

fs.mkdirSync(BAG_IMAGES_DIRECTORY, { recursive: true });

app.use(cors());
app.use(express.json());
app.use("/bags", express.static(BAG_IMAGES_DIRECTORY));
app.use(express.static(path.join(__dirname, "dist")));

function base64UrlEncode(value) {
  return Buffer.from(value).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecode(value) {
  return Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
}

function createToken(payload) {
  const header = { alg: "HS256", typ: "JWT" };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signatureInput = `${encodedHeader}.${encodedPayload}`;
  const signature = crypto.createHmac("sha256", JWT_SECRET).update(signatureInput).digest("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

function verifyToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [header, payload, signature] = parts;
  const expectedSignature = crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${payload}`).digest("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  if (expectedSignature !== signature) return null;

  try {
    return JSON.parse(base64UrlDecode(payload));
  } catch (error) {
    return null;
  }
}

function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: "Authentication token required" });
  }

  const user = verifyToken(token);
  if (!user) return res.status(403).json({ error: "Invalid or expired token" });

  req.user = user;
  next();
}

function hashPassword(password) {
  return crypto.createHash("sha256").update(password).digest("hex");
}

function ensureAdminUser() {
  const defaultUsername = "admin";
  const defaultPassword = "admin123";
  const hashedPassword = hashPassword(defaultPassword);

  db.get("SELECT * FROM User WHERE username = ?", [defaultUsername], (err, row) => {
    if (err) return;
    if (!row) {
      db.run("INSERT INTO User (username, password, role) VALUES (?, ?, ?)", [defaultUsername, hashedPassword, "admin"]);
    }
  });
}

const createUsersTable = () => {
  db.run(`
    CREATE TABLE IF NOT EXISTS User (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'user'
    )
  `);
};

createUsersTable();
ensureAdminUser();

/* ---------- API: AGENTS ---------- */
app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body;

  console.log("Login attempt:", username);

  if (!username || !password) {
    return res.status(400).json({ error: "Username and password are required" });
  }

  db.get("SELECT * FROM User WHERE username = ?", [username], (err, user) => {
    if (err) return res.status(500).json({ error: "Database error" });
    if (!user) return res.status(401).json({ error: "Invalid credentials" });

    const validPassword = hashPassword(password) === user.password;
    if (!validPassword) return res.status(401).json({ error: "Invalid credentials" });

    const token = createToken({ id: user.id, username: user.username, role: user.role });
    res.json({ token, user: { id: user.id, username: user.username, role: user.role } });
  });
});

app.get("/api/agents", authenticateToken, (req, res) => {
  db.all("SELECT a.AgentId, a.AgentName, COUNT(s.ShopId) AS ShopCount FROM Agent a LEFT JOIN Shop s ON a.AgentId = s.AgentId GROUP BY a.AgentId, a.AgentName ORDER BY a.AgentName", [], (err, rows) => {
    if (err) return res.status(400).json({ error: err.message });
    res.json(rows);
  });
});

app.get("/api/agents/:id", authenticateToken, (req, res) => {
  db.get("SELECT * FROM Agent WHERE AgentId = ?", [req.params.id], (err, row) => {
    if (err) return res.status(400).json({ error: err.message });
    res.json(row || {});
  });
});

app.get('/api/reports/agent-summary/:agentId', authenticateToken, (req, res) => {
  const { agentId } = req.params;
  const isAll = agentId === 'all';
  const params = !isAll ? [agentId] : [];

  const sql = `
    SELECT
      a.AgentId,
      a.AgentName,
      o.OrderId,
      o.Date,
      s.ShopId,
      s.ShopName,
      s.Place,
      s.PhoneNumber,
      r.RiceType AS ItemName,
      r.Odr AS RiceOdr,
      b.BrandName AS Brand,
      b.Odr AS BrandOdr,
      oi.Bags,
      oi.Kgs,
      ROUND(oi.Bags * oi.Kgs / 100.0, 2) AS Quintals,
      oi.Rate,
      ROUND((oi.Bags * oi.Kgs / 100.0) * oi.Rate, 2) AS Amount,
      oi.Condition,
      st.Status
    FROM Orders o
    LEFT JOIN Shop s ON o.ShopId = s.ShopId
    LEFT JOIN Agent a ON s.AgentId = a.AgentId
    LEFT JOIN OrderItem oi ON o.OrderId = oi.OrderId
    LEFT JOIN Item i ON i.ItemId = oi.ItemId
    LEFT JOIN Rice r ON r.RiceId = i.RiceId
    LEFT JOIN Brand b ON b.BrandId = i.BrandId
    LEFT JOIN Status st ON st.StatusId = oi.StatusId
    WHERE oi.DeliveryID IS NULL
    ${!isAll ? 'AND s.AgentId = ?' : ''}
    ORDER BY a.AgentName, a.AgentId, o.Date, o.OrderId, r.Odr, b.Odr, oi.Kgs
  `;

  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ details: rows || [] });
  });
});

app.get('/api/reports/item-summary/:agentId', authenticateToken, (req, res) => {
  const { agentId } = req.params;
  const isAll = agentId === 'all';
  const params = !isAll ? [agentId] : [];

  const summarySql = `
    SELECT 
      r.RiceType AS ItemName,
      b.BrandName AS Brand,
      SUM(oi.Bags) AS Bags,
      ROUND(SUM(oi.Bags * oi.Kgs) / 100.0, 2) AS Quintals
    FROM Orders o
    LEFT JOIN OrderItem oi ON o.OrderId = oi.OrderId
    LEFT JOIN Shop s ON s.ShopId = o.ShopId
    LEFT JOIN Item i ON i.ItemId = oi.ItemId
    LEFT JOIN Rice r ON r.RiceId = i.RiceId
    LEFT JOIN Brand b ON b.BrandId = i.BrandId
    LEFT JOIN Status st ON st.StatusId = oi.StatusId
    WHERE oi.DeliveryID IS NULL
    ${!isAll ? 'AND s.AgentId = ?' : ''}
    GROUP BY r.RiceId, b.BrandId
    ORDER BY Quintals DESC, r.RiceType, b.BrandName
  `;

  const detailSql = `
    SELECT 
      r.RiceType AS ItemName,
      b.BrandName AS Brand,
      oi.Kgs,
      ROUND(SUM(oi.Bags * oi.Kgs) / 100.0, 2) AS Quintals
    FROM Orders o
    LEFT JOIN OrderItem oi ON o.OrderId = oi.OrderId
    LEFT JOIN Shop s ON s.ShopId = o.ShopId
    LEFT JOIN Item i ON i.ItemId = oi.ItemId
    LEFT JOIN Rice r ON r.RiceId = i.RiceId
    LEFT JOIN Brand b ON b.BrandId = i.BrandId
    LEFT JOIN Status st ON st.StatusId = oi.StatusId
    WHERE oi.DeliveryID IS NULL
    ${!isAll ? 'AND s.AgentId = ?' : ''}
    GROUP BY r.RiceId, b.BrandId, oi.Kgs
    ORDER BY r.RiceType, b.BrandName, oi.Kgs
  `;

  db.all(summarySql, params, (err, summaryRows) => {
    if (err) return res.status(500).json({ error: err.message });
    db.all(detailSql, params, (err2, detailRows) => {
      if (err2) return res.status(500).json({ error: err.message });
      res.json({ summary: summaryRows || [], details: detailRows || [] });
    });
  });
});

app.get('/api/reports/daily-report/:date', authenticateToken, (req, res) => {
  const { date } = req.params;

  const sql = `
    SELECT
      d.Id AS DeliveryId,
      d.DeliveryDate,
      d.VehicleNumber,
      a.AgentId, 
      a.AgentName, 
      s.ShopName, 
      s.Place, 
      r.RiceId AS ItemId, 
      r.RiceType AS ItemName, 
      t.Id AS TypeId, 
      t.Name AS TypeName, 
      b.BrandId AS BrandId, 
      b.BrandName AS Brand, 
      oi.OrderItemId,
      oi.Bags, 
      oi.Kgs, 
      ROUND(oi.Bags * oi.Kgs / 100.0, 2) AS Quintals, 
      ROUND(oi.Rate, 2) AS Rate, 
      ROUND((oi.Bags * oi.Kgs / 100.0) * oi.Rate, 2) AS Amount, 
      o.OrderId 
    FROM Orders o 
    LEFT JOIN Shop s ON o.ShopId = s.ShopId 
    LEFT JOIN Agent a ON s.AgentId = a.AgentId 
    LEFT JOIN OrderItem oi ON o.OrderId = oi.OrderId
    LEFT JOIN Delivery d ON oi.DeliveryId = d.Id 
    LEFT JOIN Item i ON i.ItemId = oi.ItemId 
    LEFT JOIN Rice r ON r.RiceId = i.RiceId 
    LEFT JOIN "Type" t ON t.Id = r.TypeId 
    LEFT JOIN Brand b ON b.BrandId = i.BrandId 
    LEFT JOIN Status st ON st.StatusId = oi.StatusId 
    WHERE d.Id IS NOT NULL 
      AND d.DeliveryDate = ? 
    ORDER BY d.VehicleNumber, d.Id, a.AgentName, o.OrderId, s.ShopId
  `;

  db.all(sql, [date], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    rows = rows || [];

    // -----------------------------------------
    // Build totals
    // -----------------------------------------

    const typeMap = {};
    let grandQuintals = 0;
    let grandAmount = 0;

    rows.forEach(row => {
      const typeId = row.TypeId;
      const typeName = row.TypeName || 'Unknown';

      const itemId = row.ItemId;
      const itemName = row.ItemName || 'Unknown';

      const quintals = Number(row.Quintals) || 0;
      const amount = Number(row.Amount) || 0;

      // Grand total
      grandQuintals += quintals;
      grandAmount += amount;

      // -----------------------------------------
      // Type total
      // -----------------------------------------
      if (!typeMap[typeId]) {
        typeMap[typeId] = {
          TypeId: typeId,
          TypeName: typeName,
          Quintals: 0,
          Amount: 0,
          items: {}
        };
      }

      typeMap[typeId].Quintals += quintals;
      typeMap[typeId].Amount += amount;

      // -----------------------------------------
      // Item total within Type
      // -----------------------------------------
      if (!typeMap[typeId].items[itemId]) {
        typeMap[typeId].items[itemId] = {
          ItemId: itemId,
          ItemName: itemName,
          Quintals: 0,
          Amount: 0
        };
      }

      typeMap[typeId].items[itemId].Quintals += quintals;
      typeMap[typeId].items[itemId].Amount += amount;
    });

    // -----------------------------------------
    // Convert maps to arrays and calculate AvgRate
    // -----------------------------------------

    const totals = Object.values(typeMap).map(type => {

      const items = Object.values(type.items).map(item => {
        const avgRate =
          item.Quintals > 0
            ? item.Amount / item.Quintals
            : 0;

        return {
          ItemId: item.ItemId,
          ItemName: item.ItemName,
          Quintals: Number(item.Quintals.toFixed(2)),
          AvgRate: Number(avgRate.toFixed(2)),
          Amount: Number(item.Amount.toFixed(2))
        };
      });

      return {
        TypeId: type.TypeId,
        TypeName: type.TypeName,
        Quintals: Number(type.Quintals.toFixed(2)),
        Amount: Number(type.Amount.toFixed(2)),
        items
      };
    });

    // -----------------------------------------
    // Response
    // -----------------------------------------

    res.json({
      orders: rows,

      totals: {
        types: totals,

        grandTotal: {
          Quintals: Number(grandQuintals.toFixed(2)),
          Amount: Number(grandAmount.toFixed(2))
        }
      }
    });
  });
});

app.get('/api/reports/check-report/', authenticateToken, (req, res) => {
  const sql = `
    SELECT 
      o.OrderId, 
      o.Date, 
      s.ShopName, 
      s.Place, 
      --s.PhoneNumber,
      r.RiceType AS ItemName, 
      b.BrandName As Brand, 
      oi.Bags, 
      oi.Kgs,
      oi.Bags * oi.Kgs / 100 AS Quintals,
      oi.Rate
      --(oi.Bags * oi.Kgs / 100) * oi.Rate AS Amount,
      --oi.Condition, 
      --oi.Notes,
      --st.Status
    FROM Orders o
    LEFT JOIN Shop s ON o.ShopId = s.ShopId
    LEFT JOIN OrderItem oi ON o.OrderId = oi.OrderId
    LEFT JOIN Item i ON i.ItemId = oi.ItemId
    LEFT JOIN Rice r ON r.RiceId = i.RiceId
    LEFT JOIN Brand b ON b.BrandId = i.BrandId
    LEFT JOIN Status st ON st.StatusId = oi.StatusId
    WHERE oi.DeliveryID IS NULL
    ORDER BY o.OrderId, s.ShopId
  `;
 
  db.all(sql, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ data: rows || [] });
  });
});

app.post("/api/agents", authenticateToken, (req, res) => {
  const { AgentName } = req.body;
  db.run("INSERT INTO Agent (AgentName) VALUES (?)", [AgentName], function (err) {
    if (err) return res.status(400).json({ error: err.message });
    res.json({ AgentId: this.lastID, AgentName });
  });
});

app.put("/api/agents/:id", authenticateToken, (req, res) => {
  const { AgentName } = req.body;
  db.run(
    "UPDATE Agent SET AgentName=? WHERE AgentId=?",
    [AgentName, req.params.id],
    function (err) {
      if (err) return res.status(400).json({ error: err.message });
      res.json({ changes: this.changes });
    }
  );
});

app.delete("/api/agents/:id", authenticateToken, (req, res) => {
  db.run("DELETE FROM Agent WHERE AgentId=?", [req.params.id], function (err) {
    if (err) return res.status(400).json({ error: err.message });
    res.json({ deleted: this.changes });
  });
});

/* ---------- API: ITEMS ---------- */
// app.get("/api/items", authenticateToken, (req, res) => {
//   db.all("SELECT * FROM Item ORDER BY Name", [], (err, rows) => {
//     if (err) return res.status(400).json({ error: err.message });
//     res.json(rows);
//   });
// });

app.get("/api/ricesummary", (req, res) => {

    const sql = `
            SELECT 
              r.RiceId AS RiceId,
              r.RiceType AS ItemName,
              ROUND(SUM(oi.Bags * oi.Kgs) / 100.0, 2) AS Quintals
            FROM Orders o
            LEFT JOIN OrderItem oi ON o.OrderId = oi.OrderId
            LEFT JOIN Item i ON i.ItemId = oi.ItemId
            LEFT JOIN Rice r ON r.RiceId = i.RiceId
            WHERE oi.deliveryId IS NULL
            GROUP BY i.RiceId
            ORDER BY r.Odr
    `;

    db.all(sql, [], (err, rows) => {
        if (err) {
            console.error(err);
            return res.status(500).json({
                success: false,
                error: "Database error"
            });
        }

        res.json(rows);
    });
});

app.get("/api/rice-report", (req, res) => {
  const riceId = req.query.riceId || "all";
  return app._router.handle ? res.redirect(307, `/api/rice-report/${encodeURIComponent(riceId)}`) : res.json({ items: [], details: [], riceName: "All Rice", selectedRice: riceId });
});

app.get("/api/rice-report/:riceId", (req, res) => {
  const { riceId } = req.params;

  let filter = "";
  let params = [];

  if (riceId !== "all") {
    filter = "AND r.RiceId = ?";
    params.push(riceId);
  }

  const query = `
    SELECT 
      o.OrderId, 
      o.Date, 
      s.ShopName, 
      s.Place, 
      s.PhoneNumber,
      r.RiceType AS ItemName,
      b.BrandName AS Brand,
      oi.Bags,
      oi.Kgs,
      ROUND((oi.Bags * oi.Kgs) / 100.0, 2) AS Quintals,
      oi.Rate,
      ROUND(((oi.Bags * oi.Kgs) / 100.0) * oi.Rate, 2) AS Amount,
      oi.Condition,
      oi.Notes,
      st.Status
    FROM Orders o
    LEFT JOIN Shop s ON o.ShopId = s.ShopId
    LEFT JOIN OrderItem oi ON o.OrderId = oi.OrderId
    LEFT JOIN Item i ON i.ItemId = oi.ItemId
    LEFT JOIN Rice r ON r.RiceId = i.RiceId
    LEFT JOIN Brand b ON b.BrandId = i.BrandId
    LEFT JOIN Status st ON st.StatusId = oi.StatusId
    WHERE oi.DeliveryID IS NULL ${filter}
    ORDER BY o.Date, o.OrderId, s.ShopId
  `;

  db.all("SELECT RiceId, RiceType AS Name FROM Rice ORDER BY Odr", [], (err, items) => {
    if (err) {
      console.error("Error fetching rice types:", err);
      return res.status(500).json({ success: false, error: "Error fetching rice types" });
    }

    db.all(query, params, (err2, details) => {
      if (err2) {
        console.error("Error running rice query:", err2);
        return res.status(500).json({ success: false, error: "Error fetching rice report" });
      }

      let riceName = "All Rice";
      if (riceId !== "all") {
        const found = items.find(r => String(r.RiceId) === String(riceId));
        riceName = found ? `${found.Name}` : "Unknown Rice";
      }

      res.json({
        items: items || [],
        selectedRice: riceId,
        riceName,
        details: details || []
      });
    });
  });
});

app.get("/api/brandsummary", (req, res) => {

    const sql = `
        SELECT
            r.RiceId,
            r.RiceType AS ItemName,
            b.BrandName,
            oi.Kgs,
            SUM(oi.Bags) Bags,
            ROUND(SUM(oi.Bags * oi.Kgs) / 100.0, 2) AS Quintals
        FROM Orders o
        LEFT JOIN OrderItem oi ON o.OrderId = oi.OrderId
        LEFT JOIN Item i ON i.ItemId = oi.ItemId
        LEFT JOIN Status st ON st.StatusId = oi.StatusId
        LEFT JOIN Rice r ON r.RiceId = i.RiceId
        LEFT JOIN Brand b ON b.BrandId = i.BrandId
        WHERE oi.DeliveryID IS NULL
        GROUP BY r.RiceId, b.BrandId, oi.Kgs
        ORDER BY r.Odr, b.Odr, oi.Kgs ASC
    `;

    db.all(sql, [], (err, rows) => {
        if (err) {
            return res.status(500).json({
                success: false,
                error: "Database error"
            });
        }

        const grouped = [];

        rows.forEach(row => {
            let rice = grouped.find(x => x.RiceId === row.RiceId);

            if (!rice) {
                rice = {
                    RiceId: row.RiceId,
                    ItemName: row.ItemName,
                    Quintals: 0,
                    brands: []
                };
                grouped.push(rice);
            }

            const quintals = Number(row.Quintals);

            rice.Quintals += quintals;

            rice.brands.push({
                BrandName: row.BrandName,
                Kgs: row.Kgs,
                Bags: row.Bags,
                Quintals: quintals
            });
        });

        // Optional: Round totals to 2 decimal places
        grouped.forEach(rice => {
            rice.Quintals = Number(rice.Quintals.toFixed(2));
        });

        res.json(grouped);
    });

});

app.get("/api/agentsummary", (req, res) => {

    const sql = `
        SELECT
            a.AgentId,
            a.AgentName,
            r.RiceId,
            r.RiceType,
            b.BrandId,
            b.BrandName,
            SUM(oi.Bags) AS Bags,
            oi.Kgs AS Kgs,
            ROUND(SUM(oi.Bags * oi.Kgs) / 100.0, 2) AS Quintals
        FROM Orders o
        INNER JOIN OrderItem oi ON o.OrderId = oi.OrderId
        INNER JOIN Shop s ON s.ShopId = o.ShopId
        INNER JOIN Agent a ON a.AgentId = s.AgentId
        INNER JOIN Item i ON i.ItemId = oi.ItemId
        INNER JOIN Status st ON st.StatusId = oi.StatusId
        INNER JOIN Rice r ON r.RiceId = i.RiceId
        INNER JOIN Brand b ON b.BrandId = i.BrandId
        WHERE oi.DeliveryID IS NULL
        GROUP BY
            a.AgentId,
            r.RiceId,
            oi.Kgs,
            b.BrandId
        ORDER BY
            a.AgentId,
            r.Odr,
          b.Odr,
          oi.Kgs ASC
    `;

    db.all(sql, [], (err, rows) => {

        if (err) {
            console.error(err);
            return res.status(500).json({
                success: false,
                error: "Database error"
            });
        }

        const agents = [];

        rows.forEach(row => {

            // Agent
            let agent = agents.find(a => a.agentId === row.AgentId);

            if (!agent) {
                agent = {
                    agentId: row.AgentId,
                    agentName: row.AgentName,
                    quintals: 0,
                    rice: []
                };
                agents.push(agent);
            }

            // Rice
            let rice = agent.rice.find(r => r.riceId === row.RiceId);

            if (!rice) {
                rice = {
                    riceId: row.RiceId,
                    riceType: row.RiceType,
                    quintals: 0,
                    brands: []
                };
                agent.rice.push(rice);
            }

            // Brand
            rice.brands.push({
                brandId: row.BrandId,
                brandName: row.BrandName,
                bags: Number(row.Bags),
                kgs: Number(row.Kgs),
                quintals: Number(row.Quintals)
            });

            rice.quintals += Number(row.Quintals);
            agent.quintals += Number(row.Quintals);
        });

        // Round totals
        agents.forEach(agent => {
            agent.quintals = Number(agent.quintals.toFixed(2));

            agent.rice.forEach(rice => {
                rice.quintals = Number(rice.quintals.toFixed(2));
            });
        });

        res.json(agents);

    });

});

app.get("/api/items", (req, res) => {

    const sql = `
        SELECT 
           i.ItemId, r.RiceType Name, b.BrandName Brand, r.Kgs, r.Rate, i.RiceId, i.BrandId, i.IsActive,
           EXISTS (SELECT 1 FROM OrderItem oi WHERE oi.ItemId = i.ItemId) AS IsUsedInOrders
        FROM Item i
        LEFT JOIN Rice r ON i.RiceId = r.RiceId
        LEFT JOIN Brand b ON i.BrandId = b.BrandId
        Order by i.IsActive desc, r.Odr, b.Odr
    `;

    db.all(sql, [], (err, rows) => {
        if (err) {
            console.error(err);
            return res.status(500).json({
                success: false,
                error: "Database error"
            });
        }

        res.json(rows);
    });
});


app.get("/api/items/:id", authenticateToken, (req, res) => {
  db.get("SELECT * FROM Item WHERE ItemId = ?", [req.params.id], (err, row) => {
    if (err) return res.status(400).json({ error: err.message });
    res.json(row || {});
  });
});

app.get("/api/rices", (req, res) => {
  db.all("SELECT RiceId, RiceType, Odr, Kgs, Rate, TypeId, IsActive FROM Rice ORDER BY Odr, RiceType", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post("/api/rices", authenticateToken, (req, res) => {
  const riceType = String(req.body.RiceType || "").trim();
  const odr = Number(req.body.Odr);
  const kgs = Number(req.body.Kgs);
  const rate = Number(req.body.Rate);
  const typeId = Number(req.body.TypeId);
  if (!riceType) return res.status(400).json({ error: "Rice type is required" });
  if (!Number.isInteger(odr) || odr < 1) return res.status(400).json({ error: "A positive whole-number order is required" });
  if (!Number.isFinite(kgs) || kgs < 0) return res.status(400).json({ error: "A valid kilograms value is required" });
  if (!Number.isFinite(rate) || rate < 0) return res.status(400).json({ error: "A valid rate is required" });
  if (![1, 2, 3].includes(typeId)) return res.status(400).json({ error: "A valid rice type category is required" });

  db.run("INSERT INTO Rice (RiceType, Odr, Kgs, Rate, TypeId) VALUES (?, ?, ?, ?, ?)", [riceType, odr, kgs, rate, typeId], function (err) {
    if (err) return res.status(400).json({ error: err.message });
    res.status(201).json({ RiceId: this.lastID, RiceType: riceType, Odr: odr, Kgs: kgs, Rate: rate, TypeId: typeId });
  });
});

app.put("/api/rices/rates", authenticateToken, (req, res) => {
  if (!req.body || !Array.isArray(req.body.rates) || req.body.rates.length === 0) {
    return res.status(400).json({ error: "At least one rice rate is required" });
  }

  const rates = req.body.rates.map((rate) => ({
    RiceId: Number(rate && rate.RiceId),
    Rate: Number(rate && rate.Rate)
  }));
  const riceIds = rates.map((rate) => rate.RiceId);
  if (rates.some((rate) => !Number.isInteger(rate.RiceId) || rate.RiceId < 1 || !Number.isFinite(rate.Rate) || rate.Rate < 0)) {
    return res.status(400).json({ error: "Each rice type must have a valid ID and non-negative rate" });
  }
  if (new Set(riceIds).size !== riceIds.length) {
    return res.status(400).json({ error: "Duplicate rice types are not allowed" });
  }

  const cases = rates.map(() => "WHEN ? THEN ?").join(" ");
  const placeholders = rates.map(() => "?").join(", ");
  const sql = `UPDATE Rice SET Rate = CASE RiceId ${cases} ELSE Rate END WHERE RiceId IN (${placeholders})`;
  const params = [
    ...rates.flatMap((rate) => [rate.RiceId, rate.Rate]),
    ...riceIds
  ];

  const rollback = (status, message) => {
    db.run("ROLLBACK", (rollbackError) => {
      if (rollbackError) console.error("Unable to roll back rice rate update:", rollbackError.message);
      res.status(status).json({ error: message });
    });
  };

  db.serialize(() => {
    db.run("BEGIN IMMEDIATE", (beginError) => {
      if (beginError) return res.status(500).json({ error: "Unable to begin rice rate update" });

      db.run(sql, params, function (updateError) {
        if (updateError) return rollback(500, "Unable to update rice rates");
        if (this.changes !== rates.length) return rollback(404, "One or more rice types were not found");

        db.run("COMMIT", (commitError) => {
          if (commitError) return rollback(500, "Unable to save rice rates");
          res.json({ updated: rates.length });
        });
      });
    });
  });
});

app.put("/api/rices/:id", authenticateToken, (req, res) => {
  const riceType = String(req.body.RiceType || "").trim();
  const odr = Number(req.body.Odr);
  const kgs = Number(req.body.Kgs);
  const rate = Number(req.body.Rate);
  const typeId = Number(req.body.TypeId);
  if (!riceType) return res.status(400).json({ error: "Rice type is required" });
  if (!Number.isInteger(odr) || odr < 1) return res.status(400).json({ error: "A positive whole-number order is required" });
  if (!Number.isFinite(kgs) || kgs < 0) return res.status(400).json({ error: "A valid kilograms value is required" });
  if (!Number.isFinite(rate) || rate < 0) return res.status(400).json({ error: "A valid rate is required" });
  if (![1, 2, 3].includes(typeId)) return res.status(400).json({ error: "A valid rice type category is required" });

  db.run("UPDATE Rice SET RiceType = ?, Odr = ?, Kgs = ?, Rate = ?, TypeId = ? WHERE RiceId = ?", [riceType, odr, kgs, rate, typeId, req.params.id], function (err) {
    if (err) return res.status(400).json({ error: err.message });
    if (!this.changes) return res.status(404).json({ error: "Rice type not found" });
    res.json({ RiceId: Number(req.params.id), RiceType: riceType, Odr: odr, Kgs: kgs, Rate: rate, TypeId: typeId });
  });
});

app.delete("/api/rices/:id", authenticateToken, (req, res) => {
  db.get("SELECT COUNT(*) AS count FROM Item WHERE RiceId = ?", [req.params.id], (checkError, row) => {
    if (checkError) return res.status(500).json({ error: checkError.message });
    if (row.count) return res.status(409).json({ error: "Rice type is used by one or more items" });

    db.run("DELETE FROM Rice WHERE RiceId = ?", [req.params.id], function (err) {
      if (err) return res.status(400).json({ error: err.message });
      if (!this.changes) return res.status(404).json({ error: "Rice type not found" });
      res.json({ deleted: this.changes });
    });
  });
});

app.get("/api/brands", (req, res) => {
  db.all("SELECT BrandId, BrandName, Odr FROM Brand ORDER BY Odr, BrandName", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post("/api/brands", authenticateToken, (req, res) => {
  const brandName = String(req.body.BrandName || "").trim();
  if (!brandName) return res.status(400).json({ error: "Brand name is required" });

  db.run("INSERT INTO Brand (BrandName) VALUES (?)", [brandName], function (err) {
    if (err) return res.status(400).json({ error: err.message });
    res.status(201).json({ BrandId: this.lastID, BrandName: brandName });
  });
});

app.put("/api/brands/:id", authenticateToken, (req, res) => {
  const brandName = String(req.body.BrandName || "").trim();
  if (!brandName) return res.status(400).json({ error: "Brand name is required" });

  db.run("UPDATE Brand SET BrandName = ? WHERE BrandId = ?", [brandName, req.params.id], function (err) {
    if (err) return res.status(400).json({ error: err.message });
    if (!this.changes) return res.status(404).json({ error: "Brand not found" });
    res.json({ BrandId: Number(req.params.id), BrandName: brandName });
  });
});

app.delete("/api/brands/:id", authenticateToken, (req, res) => {
  db.get("SELECT COUNT(*) AS count FROM Item WHERE BrandId = ?", [req.params.id], (checkError, row) => {
    if (checkError) return res.status(500).json({ error: checkError.message });
    if (row.count) return res.status(409).json({ error: "Brand is used by one or more items" });

    db.run("DELETE FROM Brand WHERE BrandId = ?", [req.params.id], function (err) {
      if (err) return res.status(400).json({ error: err.message });
      if (!this.changes) return res.status(404).json({ error: "Brand not found" });
      res.json({ deleted: this.changes });
    });
  });
});

const saveItem = (req, res, itemId) => {
  const riceId = Number(req.body.RiceId);
  const brandId = Number(req.body.BrandId);
  const isActive = req.body.IsActive === false || req.body.IsActive === 0 ? 0 : 1;
  if (!Number.isInteger(riceId) || riceId <= 0 || !Number.isInteger(brandId) || brandId <= 0) {
    return res.status(400).json({ error: "Select a valid rice type and brand" });
  }

  db.get(
    `SELECT
      EXISTS(SELECT 1 FROM Rice WHERE RiceId = ?) AS hasRice,
      EXISTS(SELECT 1 FROM Brand WHERE BrandId = ?) AS hasBrand`,
    [riceId, brandId],
    (checkError, references) => {
      if (checkError) return res.status(500).json({ error: checkError.message });
      if (!references.hasRice || !references.hasBrand) {
        return res.status(400).json({ error: "Selected rice type or brand does not exist" });
      }

      const sql = itemId
        ? "UPDATE Item SET RiceId = ?, BrandId = ?, IsActive = ? WHERE ItemId = ?"
        : "INSERT INTO Item (RiceId, BrandId, IsActive) VALUES (?, ?, ?)";
      const params = itemId ? [riceId, brandId, isActive, itemId] : [riceId, brandId, isActive];
      db.run(sql, params, function (err) {
        if (err) return res.status(400).json({ error: err.message });
        if (itemId && !this.changes) return res.status(404).json({ error: "Item not found" });
        res.status(itemId ? 200 : 201).json({
          ItemId: itemId ? Number(itemId) : this.lastID,
          RiceId: riceId,
          BrandId: brandId,
          IsActive: isActive,
        });
      });
    }
  );
};

app.post("/api/items", authenticateToken, (req, res) => {
  saveItem(req, res, null);
});

app.put("/api/items/:id", authenticateToken, (req, res) => {
  saveItem(req, res, req.params.id);
});

app.delete("/api/items/:id", authenticateToken, (req, res) => {
  db.get("SELECT COUNT(*) AS count FROM OrderItem WHERE ItemId = ?", [req.params.id], (checkError, row) => {
    if (checkError) return res.status(500).json({ error: checkError.message });
    if (row.count) return res.status(409).json({ error: "Item is used by one or more orders" });

    db.run("DELETE FROM Item WHERE ItemId = ?", [req.params.id], function (err) {
      if (err) return res.status(400).json({ error: err.message });
      if (!this.changes) return res.status(404).json({ error: "Item not found" });
      res.json({ deleted: this.changes });
    });
  });
});

app.patch("/api/items/:id/active", authenticateToken, (req, res) => {
  const isActive = req.body.isActive ? 1 : 0;
  db.run(
    "UPDATE Item SET IsActive=? WHERE ItemId=?",
    [isActive, req.params.id],
    function (err) {
      if (err) return res.status(400).json({ error: err.message });
      if (!this.changes) return res.status(404).json({ error: "Item not found" });
      res.json({ ItemId: Number(req.params.id), IsActive: isActive });
    }
  );
});

const listBagImageFiles = (callback) => {
  fs.readdir(BAG_IMAGES_DIRECTORY, { withFileTypes: true }, (err, entries) => {
    if (err) return callback(err);
    const imageFiles = entries
      .filter((entry) => entry.isFile() && /\.(jpe?g|png|gif|webp)$/i.test(entry.name))
      .map((entry) => entry.name)
      .sort((first, second) => first.localeCompare(second));
    callback(null, imageFiles);
  });
};

const resolveBagImagePath = (value, callback) => {
  const imagePath = String(value || "").replace(/\\/g, "/");
  const imageName = imagePath.startsWith("bags/") ? imagePath.slice("bags/".length) : imagePath;
  if (!imageName || path.basename(imageName) !== imageName) {
    return callback(null, null);
  }

  listBagImageFiles((err, imageFiles) => {
    if (err) return callback(err);
    callback(null, imageFiles.includes(imageName) ? `bags/${imageName}` : null);
  });
};

/* ---------- API: BAGS CATALOG ---------- */
app.get("/api/bags", authenticateToken, (req, res) => {
  db.all("SELECT BagId, BagName, BagPath FROM Bags ORDER BY BagId", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.get("/api/bags/images", authenticateToken, (req, res) => {
  listBagImageFiles((err, imageFiles) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(imageFiles);
  });
});

app.post("/api/bags", authenticateToken, (req, res) => {
  const bagName = String(req.body.BagName || "").trim();
  if (!bagName) return res.status(400).json({ error: "Bag name is required" });

  resolveBagImagePath(req.body.BagPath, (imageError, bagPath) => {
    if (imageError) return res.status(500).json({ error: imageError.message });
    if (!bagPath) return res.status(400).json({ error: "Select an image from the bags folder" });

    db.run("INSERT INTO Bags (BagName, BagPath) VALUES (?, ?)", [bagName, bagPath], function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.status(201).json({ BagId: this.lastID, BagName: bagName, BagPath: bagPath });
    });
  });
});

app.put("/api/bags/:id", authenticateToken, (req, res) => {
  const bagName = String(req.body.BagName || "").trim();
  if (!bagName) return res.status(400).json({ error: "Bag name is required" });

  resolveBagImagePath(req.body.BagPath, (imageError, bagPath) => {
    if (imageError) return res.status(500).json({ error: imageError.message });
    if (!bagPath) return res.status(400).json({ error: "Select an image from the bags folder" });

    db.run("UPDATE Bags SET BagName = ?, BagPath = ? WHERE BagId = ?", [bagName, bagPath, req.params.id], function (err) {
      if (err) return res.status(500).json({ error: err.message });
      if (!this.changes) return res.status(404).json({ error: "Bag not found" });
      res.json({ BagId: Number(req.params.id), BagName: bagName, BagPath: bagPath });
    });
  });
});

app.delete("/api/bags/:id", authenticateToken, (req, res) => {
  db.run("DELETE FROM Bags WHERE BagId = ?", [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    if (!this.changes) return res.status(404).json({ error: "Bag not found" });
    res.json({ deleted: this.changes });
  });
});

/* ---------- API: SHOPS (JOIN with Agent) ---------- */
/* LIST with AgentName */

app.get("/api/shops", authenticateToken, (req, res) => {
  const sql = `
    SELECT s.ShopId, s.ShopName, s.Place, s.Address, s.PhoneNumber, 
       s.GST, s.AgentId, a.AgentName, COUNT(o.OrderId) AS PendingOrders
FROM Shop s
LEFT JOIN Agent a ON a.AgentId = s.AgentId
LEFT JOIN Orders o ON o.ShopId = s.ShopId 
LEFT JOIN OrderItem oi ON o.OrderId = oi.OrderId
WHERE oi.DeliveryId IS NULL
GROUP BY s.ShopId
ORDER BY s.ShopName
  `;
  db.all(sql, [], (err, rows) => {
    if (err) return res.status(400).json({ error: err.message });
    res.json(rows);
  });
});

/* SINGLE shop (no join needed for edit modal) */
app.get("/api/shops/:id", authenticateToken, (req, res) => {
  db.get("SELECT * FROM Shop WHERE ShopId = ?", [req.params.id], (err, row) => {
    if (err) return res.status(400).json({ error: err.message });
    res.json(row || {});
  });
});

app.post("/api/shops", authenticateToken, (req, res) => {
  const { ShopName, Place, Address, PhoneNumber, GST, AgentId } = req.body;

  const sql = `
    INSERT INTO Shop (ShopName, Place, Address, PhoneNumber, GST, AgentId)
    VALUES (?,?,?,?,?,?)
  `;
  db.run(sql, [ShopName, Place || null, Address || null, PhoneNumber || null, GST || null, AgentId || null],
    function (err) {
      if (err) return res.status(400).json({ error: err.message });
      res.json({ ShopId: this.lastID });
    }
  );
});

app.put("/api/shops/:id", authenticateToken, (req, res) => {
  const { ShopName, Place, Address, PhoneNumber, GST, AgentId } = req.body;
  const sql = `
    UPDATE Shop SET ShopName=?, Place=?, Address=?, PhoneNumber=?, GST=?, AgentId=?
    WHERE ShopId=?
  `;
  db.run(
    sql,
    [ShopName, Place || null, Address || null, PhoneNumber || null, GST || null, AgentId || null, req.params.id],
    function (err) {
      if (err) return res.status(400).json({ error: err.message });
      res.json({ changes: this.changes });
    }
  );
});

app.delete("/api/shops/:id", authenticateToken, (req, res) => {
  db.run("DELETE FROM Shop WHERE ShopId=?", [req.params.id], function (err) {
    if (err) return res.status(400).json({ error: err.message });
    res.json({ deleted: this.changes });
  });
});

function isValidDeliveryDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === value;
}

function validateDeliveryInput(body = {}, requireStatus = true) {
  const DeliveryDate = typeof body.DeliveryDate === "string" ? body.DeliveryDate.trim() : "";
  const VehicleNumber = typeof body.VehicleNumber === "string" ? body.VehicleNumber.trim() : "";
  const Status = Number(body.Status);

  if (!isValidDeliveryDate(DeliveryDate)) return "A valid DeliveryDate is required";
  if (!VehicleNumber) return "VehicleNumber is required";
  if (requireStatus && (!Number.isInteger(Status) || ![1, 2, 3].includes(Status))) {
    return "Status must be 1 (loading), 2 (transport), or 3 (delivered)";
  }
  return null;
}

app.get("/api/deliveries", authenticateToken, (req, res) => {
  const { date } = req.query;
  if (!isValidDeliveryDate(date)) {
    return res.status(400).json({ error: "A valid date query parameter is required" });
  }

  db.all(
    `SELECT d.Id, d.DeliveryDate, d.VehicleNumber, d.Status,
            EXISTS (SELECT 1 FROM OrderItem oi WHERE oi.DeliveryId = d.Id) AS HasAssignedItems,
            COALESCE((
              SELECT ROUND(SUM(oi.Bags * oi.Kgs) / 100.0, 2)
              FROM OrderItem oi
              WHERE oi.DeliveryId = d.Id
            ), 0) AS TotalQuintals,
            COALESCE((
              SELECT ROUND(SUM((oi.Bags * oi.Kgs / 100.0) * oi.Rate), 2)
              FROM OrderItem oi
              WHERE oi.DeliveryId = d.Id
            ), 0) AS TotalAmount
     FROM Delivery d
     WHERE d.DeliveryDate = ?
     ORDER BY d.Id DESC`,
    [date],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      db.all(
        `SELECT oi.DeliveryId, oi.ItemId, r.RiceType AS ItemName, b.BrandName AS Brand,
                CASE WHEN LOWER(COALESCE(b.BrandName, '')) = 'other' THEN COALESCE(oi.Notes, '') ELSE '' END AS Notes,
                oi.Kgs, SUM(oi.Bags) AS Bags,
                ROUND(SUM(oi.Bags * oi.Kgs), 2) AS TotalKgs,
                ROUND(SUM(oi.Bags * oi.Kgs) / 100.0, 2) AS Quintals
         FROM OrderItem oi
         INNER JOIN Delivery d ON d.Id = oi.DeliveryId
         LEFT JOIN Item i ON i.ItemId = oi.ItemId
         LEFT JOIN Rice r ON r.RiceId = i.RiceId
         LEFT JOIN Brand b ON b.BrandId = i.BrandId
         WHERE d.DeliveryDate = ?
         GROUP BY oi.DeliveryId, oi.ItemId, oi.Kgs,
                  CASE WHEN LOWER(COALESCE(b.BrandName, '')) = 'other' THEN COALESCE(oi.Notes, '') ELSE '' END
         ORDER BY oi.DeliveryId, r.RiceType, b.BrandName, oi.Kgs, Notes`,
        [date],
        (summaryError, summaryRows) => {
          if (summaryError) return res.status(500).json({ error: summaryError.message });

          const summariesByDelivery = new Map();
          (summaryRows || []).forEach((summary) => {
            const deliverySummaries = summariesByDelivery.get(summary.DeliveryId) || {
              BagsByKgs: new Map(),
              Items: [],
            };
            const kgsKey = summary.Kgs == null ? '—' : String(summary.Kgs);
            const kgsSummary = deliverySummaries.BagsByKgs.get(kgsKey) || {
              Kgs: summary.Kgs,
              Bags: 0,
              Quintals: 0,
            };
            kgsSummary.Bags += Number(summary.Bags) || 0;
            kgsSummary.Quintals += Number(summary.Quintals) || 0;
            deliverySummaries.BagsByKgs.set(kgsKey, kgsSummary);
            deliverySummaries.Items.push({
              ItemId: summary.ItemId,
              ItemName: summary.ItemName,
              Brand: summary.Brand,
              Notes: summary.Notes,
              Kgs: summary.Kgs,
              Bags: summary.Bags,
              TotalKgs: summary.TotalKgs,
              Quintals: summary.Quintals,
            });
            summariesByDelivery.set(summary.DeliveryId, deliverySummaries);
          });

          res.json((rows || []).map((delivery) => {
            const summary = summariesByDelivery.get(delivery.Id);
            return {
              ...delivery,
              BagsByKgs: summary ? Array.from(summary.BagsByKgs.values()) : [],
              Items: summary ? summary.Items : [],
            };
          }));
        }
      );
    }
  );
});

app.post("/api/deliveries", authenticateToken, (req, res) => {
  const validationError = validateDeliveryInput(req.body, false);
  if (validationError) return res.status(400).json({ error: validationError });

  const { DeliveryDate, VehicleNumber } = req.body;
  db.run(
    "INSERT INTO Delivery (DeliveryDate, VehicleNumber, Status) VALUES (?, ?, ?)",
    [DeliveryDate.trim(), VehicleNumber.trim(), 3],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.status(201).json({ Id: this.lastID });
    }
  );
});

app.put("/api/deliveries/:id", authenticateToken, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: "A valid delivery Id is required" });
  }
  const validationError = validateDeliveryInput(req.body);
  if (validationError) return res.status(400).json({ error: validationError });

  const { DeliveryDate, VehicleNumber, Status } = req.body;
  db.run(
    "UPDATE Delivery SET DeliveryDate = ?, VehicleNumber = ?, Status = ? WHERE Id = ?",
    [DeliveryDate.trim(), VehicleNumber.trim(), Number(Status), id],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      if (!this.changes) return res.status(404).json({ error: "Delivery not found" });
      res.json({ updated: this.changes });
    }
  );
});

app.delete("/api/deliveries/:id", authenticateToken, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: "A valid delivery Id is required" });
  }

  const rollback = (status, message) => {
    db.run("ROLLBACK", (rollbackError) => {
      if (rollbackError) console.error("Error rolling back delivery deletion:", rollbackError.message);
      res.status(status).json({ error: message });
    });
  };

  db.serialize(() => {
    db.run("BEGIN IMMEDIATE", (beginError) => {
      if (beginError) return res.status(500).json({ error: "Unable to begin delivery deletion" });

      db.get("SELECT Id FROM Delivery WHERE Id = ?", [id], (lookupError, delivery) => {
        if (lookupError) return rollback(500, "Unable to load delivery");
        if (!delivery) return rollback(404, "Delivery not found");

        db.run("UPDATE OrderItem SET DeliveryId = NULL WHERE DeliveryId = ?", [id], (updateError) => {
          if (updateError) return rollback(500, "Unable to clear delivery item assignments");

          db.run("DELETE FROM Delivery WHERE Id = ?", [id], function (deleteError) {
            if (deleteError) return rollback(500, "Unable to delete delivery");
            if (!this.changes) return rollback(404, "Delivery not found");
            const deleted = this.changes;

            db.run("COMMIT", (commitError) => {
              if (commitError) return rollback(500, "Unable to save delivery deletion");
              res.json({ deleted });
            });
          });
        });
      });
    });
  });
});

app.put("/api/orders/:orderId/items/delivery", authenticateToken, (req, res) => {
  const orderId = Number(req.params.orderId);
  const deliveryId = Number(req.body?.DeliveryId);
  const requestedItemIds = req.body?.OrderItemIds;

  if (!Number.isSafeInteger(orderId) || orderId < 1) {
    return res.status(400).json({ error: "A valid order Id is required" });
  }
  if (!Number.isSafeInteger(deliveryId) || deliveryId < 1) {
    return res.status(400).json({ error: "A valid delivery Id is required" });
  }
  if (!Array.isArray(requestedItemIds)) {
    return res.status(400).json({ error: "OrderItemIds must be an array" });
  }

  const itemIds = requestedItemIds.map(Number);
  if (itemIds.some((id) => !Number.isSafeInteger(id) || id < 1) ||
      new Set(itemIds).size !== itemIds.length) {
    return res.status(400).json({ error: "OrderItemIds must contain unique positive integers" });
  }

  const rollback = (status, message) => {
    db.run("ROLLBACK", (rollbackError) => {
      if (rollbackError) console.error("Error rolling back delivery item assignment:", rollbackError.message);
      res.status(status).json({ error: message });
    });
  };

  db.serialize(() => {
    db.run("BEGIN IMMEDIATE", (beginError) => {
      if (beginError) return res.status(500).json({ error: "Unable to begin delivery assignment" });

      db.get("SELECT OrderId FROM Orders WHERE OrderId = ?", [orderId], (orderError, orderRow) => {
        if (orderError) return rollback(500, "Unable to validate order");
        if (!orderRow) return rollback(404, "Order not found");

        db.get("SELECT Id, Status FROM Delivery WHERE Id = ?", [deliveryId], (deliveryError, deliveryRow) => {
          if (deliveryError) return rollback(500, "Unable to validate delivery");
          if (!deliveryRow) return rollback(404, "Delivery not found");

          db.get(
            "SELECT 1 AS HasAssignedItems FROM OrderItem WHERE DeliveryId = ? LIMIT 1",
            [deliveryId],
            (assignedItemsError, assignedItems) => {
              if (assignedItemsError) return rollback(500, "Unable to validate delivery items");
              const isDelivered = Number(deliveryRow.Status) === 3;
              if (isDelivered && assignedItems) {
                return rollback(409, "Items cannot be assigned to a delivered vehicle");
              }

              const resetNewDeliveryStatus = isDelivered && itemIds.length > 0;
              const finish = () => {
                db.run("COMMIT", (commitError) => {
                  if (commitError) return rollback(500, "Unable to save delivery assignments");
                  res.json({
                    updated: itemIds.length,
                    DeliveryStatus: resetNewDeliveryStatus ? 1 : Number(deliveryRow.Status),
                  });
                });
              };

              const saveItems = () => {
                if (!itemIds.length) return finish();

                const placeholders = itemIds.map(() => "?").join(",");
                db.run(
                  `UPDATE OrderItem SET DeliveryId = ? WHERE OrderId = ? AND OrderItemId IN (${placeholders})`,
                  [deliveryId, orderId, ...itemIds],
                  (assignError) => {
                    if (assignError) return rollback(500, "Unable to assign selected order items");
                    finish();
                  }
                );
              };

              const assignItems = () => {
                if (!resetNewDeliveryStatus) return saveItems();

                db.run("UPDATE Delivery SET Status = 1 WHERE Id = ? AND Status = 3", [deliveryId], function (statusError) {
                  if (statusError) return rollback(500, "Unable to update delivery status");
                  if (!this.changes) return rollback(409, "Delivery status changed before items could be assigned");
                  saveItems();
                });
              };

              if (!itemIds.length) return assignItems();

              const placeholders = itemIds.map(() => "?").join(",");
              db.all(
                `SELECT oi.OrderItemId, oi.DeliveryId, d.Status AS DeliveryStatus
                 FROM OrderItem oi
                 LEFT JOIN Delivery d ON d.Id = oi.DeliveryId
                 WHERE oi.OrderId = ? AND oi.OrderItemId IN (${placeholders})`,
                [orderId, ...itemIds],
                (itemsError, rows) => {
                  if (itemsError) return rollback(500, "Unable to validate order items");
                  if (rows.length !== itemIds.length) {
                    return rollback(400, "One or more selected items do not belong to this order");
                  }
                  if (rows.some((row) => row.DeliveryId || Number(row.DeliveryStatus) === 3)) {
                    return rollback(409, "Items already assigned to a delivery cannot be reassigned");
                  }
                  assignItems();
                }
              );
            }
          );
        });
      });
    });
  });
});

app.put("/api/orders/:orderId/items/delivery/unassign", authenticateToken, (req, res) => {
  const orderId = Number(req.params.orderId);
  const requestedItemIds = req.body?.OrderItemIds;

  if (!Number.isSafeInteger(orderId) || orderId < 1) {
    return res.status(400).json({ error: "A valid order Id is required" });
  }
  if (!Array.isArray(requestedItemIds) || requestedItemIds.length === 0) {
    return res.status(400).json({ error: "OrderItemIds must be a non-empty array" });
  }

  const itemIds = requestedItemIds.map(Number);
  if (itemIds.some((id) => !Number.isSafeInteger(id) || id < 1) ||
      new Set(itemIds).size !== itemIds.length) {
    return res.status(400).json({ error: "OrderItemIds must contain unique positive integers" });
  }

  const rollback = (status, message) => {
    db.run("ROLLBACK", (rollbackError) => {
      if (rollbackError) console.error("Error rolling back delivery item removal:", rollbackError.message);
      res.status(status).json({ error: message });
    });
  };

  db.serialize(() => {
    db.run("BEGIN IMMEDIATE", (beginError) => {
      if (beginError) return res.status(500).json({ error: "Unable to begin delivery item update" });

      db.get("SELECT OrderId FROM Orders WHERE OrderId = ?", [orderId], (orderError, order) => {
        if (orderError) return rollback(500, "Unable to validate order");
        if (!order) return rollback(404, "Order not found");

        const placeholders = itemIds.map(() => "?").join(",");
        db.all(
          `SELECT OrderItemId, DeliveryId
           FROM OrderItem
           WHERE OrderId = ? AND OrderItemId IN (${placeholders})`,
          [orderId, ...itemIds],
          (itemsError, rows) => {
            if (itemsError) return rollback(500, "Unable to validate selected order items");
            if (rows.length !== itemIds.length) {
              return rollback(400, "One or more selected items do not belong to this order");
            }
            if (rows.some((row) => !row.DeliveryId)) {
              return rollback(409, "One or more selected items are no longer assigned to a delivery");
            }

            db.run(
              `UPDATE OrderItem
               SET DeliveryId = NULL
               WHERE OrderId = ? AND OrderItemId IN (${placeholders}) AND DeliveryId IS NOT NULL`,
              [orderId, ...itemIds],
              function (updateError) {
                if (updateError) return rollback(500, "Unable to mark selected items as not delivered");
                if (this.changes !== itemIds.length) {
                  return rollback(409, "Selected item assignments changed before they could be updated");
                }

                const updated = this.changes;
                db.run("COMMIT", (commitError) => {
                  if (commitError) return rollback(500, "Unable to save delivery item changes");
                  res.json({ updated });
                });
              }
            );
          }
        );
      });
    });
  });
});

app.get("/api/orders/:orderId/items", authenticateToken, (req, res) => {
  const orderId = Number(req.params.orderId);
  if (!Number.isSafeInteger(orderId) || orderId < 1) {
    return res.status(400).json({ error: "A valid order Id is required" });
  }

  db.all(
    `SELECT oi.*, d.DeliveryDate, d.VehicleNumber, d.Status AS DeliveryStatus
     FROM OrderItem oi
     LEFT JOIN Delivery d ON d.Id = oi.DeliveryId
     WHERE oi.OrderId = ?
     ORDER BY oi.OrderItemId`,
    [orderId],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    }
  );
});

// Get Orders
app.get("/api/orders/:agentId", authenticateToken, (req, res) => {
  const isAllAgents = req.params.agentId === "all";
  const sql = `
    SELECT 
      o.OrderId, 
      o.Date, 
      o.ShopId,
      sh.AgentId,
      a.AgentName, 
      sh.ShopName,
      sh.Place,
      sh.Address,
      sh.GST,
      sh.PhoneNumber,
      COUNT(oi.ItemId) AS Items,
      r.RiceType as ItemName,
      b.BrandName as Brand,
      oi.Bags,
      oi.Kgs,
      ROUND(SUM(oi.Bags), 2) as TotalBags,
      ROUND(oi.Bags * oi.Kgs / 100,2) as Quintals,
      oi.Rate,
      oi.Condition,
      ROUND( SUM(oi.Bags * oi.Kgs / 100 ), 2) AS TotalQuintals,
      ROUND(SUM((oi.Bags * oi.Kgs / 100) * oi.Rate), 0) AS TotalAmount,
      GROUP_CONCAT(
          r.RiceType || ' ' || b.BrandName || ', ' ||
          printf('%g', oi.Bags) || ' * ' ||
          printf('%g', oi.Kgs) || ' kgs @  ₹' ||
          printf('%g', oi.Rate),
          '\n'
      ) AS Items
    FROM Orders o
    LEFT JOIN Shop sh ON o.ShopId = sh.ShopId
    LEFT JOIN Agent a ON sh.AgentId = a.AgentId
    LEFT JOIN OrderItem oi ON oi.OrderId = o.OrderId
    LEFT JOIN Item i ON i.ItemId = oi.ItemId
    LEFT JOIN Rice r ON r.RiceId = i.RiceId
    LEFT JOIN Brand b ON i.BrandId = b.BrandId
    LEFT JOIN Status st ON st.StatusId = oi.StatusId
      WHERE oi.DeliveryId is Null AND (
        NOT EXISTS (
          SELECT 1
          FROM OrderItem existingItem
          WHERE existingItem.OrderId = o.OrderId
        )
        OR EXISTS (
          SELECT 1
          FROM OrderItem pendingItem
          WHERE pendingItem.OrderId = o.OrderId
            AND pendingItem.DeliveryId IS NULL
        )
      )
      ${isAllAgents ? "" : "AND sh.AgentId = ?"}
    GROUP BY o.OrderId
    ORDER BY o.OrderId DESC;
  `;

    db.all(sql, isAllAgents ? [] : [req.params.agentId], (err, orders) => {
    if (err) return res.status(400).json({ error: err.message });
    res.json(orders);
  });
});

//add order with duplicate check
app.post("/api/orders", authenticateToken, (req, res) => {
  const { Date, AgentId, ShopId } = req.body;

  // First, check for existing order
  const checkSql = `
    SELECT * FROM Orders
    WHERE Date = ? AND ShopId = ?
  `;
  db.get(checkSql, [Date, ShopId], (err, existingOrder) => {
    if (err) {
      return res.status(500).json({ error: "Database error" });
    }

    if (existingOrder) {
      // Already exists
      return res.status(409).json({ error: "Shop already added for this date" }); // 409 Conflict
    }

    // If not exists, insert new order
    const insertSql = `
      INSERT INTO Orders (Date, ShopId)
      VALUES (?, ?)
    `;
    db.run(insertSql, [Date, ShopId], function (err) {
      if (err) {
        return res.status(500).json({ error: "Insert failed" });
      }

      return res.json({ success: true, orderId: this.lastID });
    });
  });
});

app.put("/api/orders/:id/assignment", authenticateToken, (req, res) => {
  const { AgentId, ShopId } = req.body;

  if (!AgentId || !ShopId) {
    return res.status(400).json({ error: "AgentId and ShopId are required" });
  }

  db.get(
    `SELECT OrderId, Date
     FROM Orders o
     WHERE OrderId = ?
       AND NOT EXISTS (
         SELECT 1 FROM OrderItem oi
         WHERE oi.OrderId = o.OrderId AND oi.DeliveryId IS NOT NULL
       )`,
    [req.params.id],
    (orderError, order) => {
      if (orderError) return res.status(500).json({ error: "Unable to load order" });
      if (!order) return res.status(404).json({ error: "Order not found or already assigned to a delivery" });

      db.get(
        "SELECT ShopId FROM Shop WHERE ShopId = ? AND AgentId = ?",
        [ShopId, AgentId],
        (shopError, shop) => {
          if (shopError) return res.status(500).json({ error: "Unable to validate shop assignment" });
          if (!shop) return res.status(400).json({ error: "Shop does not belong to the selected agent" });

          db.get(
            "SELECT OrderId FROM Orders WHERE Date = ? AND ShopId = ? AND OrderId != ?",
            [order.Date, ShopId, req.params.id],
            (duplicateError, duplicateOrder) => {
              if (duplicateError) return res.status(500).json({ error: "Unable to validate order assignment" });
              if (duplicateOrder) {
                return res.status(409).json({ error: "An order already exists for this shop and date" });
              }

              db.run(
                `UPDATE Orders
                 SET ShopId = ?
                 WHERE OrderId = ?
                   AND NOT EXISTS (
                     SELECT 1 FROM OrderItem oi
                     WHERE oi.OrderId = Orders.OrderId AND oi.DeliveryId IS NOT NULL
                   )`,
                [ShopId, req.params.id],
                function (updateError) {
                  if (updateError) return res.status(500).json({ error: "Unable to update order assignment" });
                  if (!this.changes) return res.status(404).json({ error: "Order not found or already assigned to a delivery" });
                  res.json({ message: "Order assignment updated successfully" });
                }
              );
            }
          );
        }
      );
    }
  );
});

// Delete order by ID
app.delete("/api/orders/:id", authenticateToken, (req, res) => {
  const orderId = req.params.id;

  // Optional: if you have child tables (OrderItems), delete them first
  db.run("DELETE FROM OrderItem WHERE OrderId = ?", [orderId], function (err) {
    if (err) {
      console.error("Error deleting order items:", err);
      return res.status(500).json({ error: "Failed to delete order items" });
    }

    // Now delete the order itself
    db.run("DELETE FROM Orders WHERE OrderId = ?", [orderId], function (err2) {
      if (err2) {
        console.error("Error deleting order:", err2);
        return res.status(500).json({ error: "Failed to delete order" });
      }

      if (this.changes === 0) {
        // Nothing deleted → Order not found
        return res.status(404).json({ error: "Order not found" });
      }

      res.json({ message: "Order deleted successfully" });
    });
  });
});

app.get("/api/agents/:agentId/shops", authenticateToken, (req, res) => {
  const { agentId } = req.params;
  db.all(
    "SELECT * FROM Shop WHERE AgentId = ?",
    [agentId],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    }
  );
});

// Show order items page

// Add item
app.post("/orders/:orderId/items/add", (req, res) => {
  const { orderId } = req.params;

  const { ItemId, Bags, Kgs, Rate, Condition, StatusId, Notes } = req.body;

  // Check if item already exists for this order
  db.get("SELECT * FROM OrderItem WHERE OrderId = ? AND ItemId = ?", [orderId, ItemId], (err, row) => {
    if (err) return res.json({ error: "Database error" });
    //if (row) return res.json({ error: "This item is already added for this order" });

    // Insert new item
    const sql = `INSERT INTO OrderItem (OrderId, ItemId, Bags, Kgs, Rate, Condition, StatusId, Notes)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
    db.run(sql, [orderId, ItemId, Bags, Kgs, Rate, Condition, StatusId, Notes], function(err2){
      if (err2) return res.json({ error: "Failed to add item" });

      db.get(`SELECT 
                oi.OrderItemId, 
                r.RiceType  || ' - ' || b.BrandName AS ItemName, 
                oi.Bags, 
                oi.Kgs, 
                oi.Rate, 
                oi.Condition, 
                s.Status AS StatusName, 
                oi.Notes
              FROM OrderItem oi
              JOIN Item i ON oi.ItemId = i.ItemId
              JOIN Rice r ON i.RiceId = r.RiceId
              JOIN Brand b ON i.BrandId = b.BrandId
              JOIN Status s ON oi.StatusId = s.StatusId
              WHERE oi.OrderItemId = ?`, [this.lastID], (err3, row2) => {
        if (err3) return res.json({ error: "Error fetching item" });
        res.json(row2);
      });
    });
  });
});

// Update an order item
app.post("/orders/:orderId/items/edit/:id", (req, res) => {
  const { id } = req.params;
  const { ItemId, Bags, Kgs, Rate, Condition, StatusId, Notes } = req.body;

  const sql = `
    UPDATE OrderItem
    SET ItemId = ?, Bags = ?, Kgs = ?, Rate = ?, Condition = ?, StatusId = ?, Notes = ?
    WHERE OrderItemId = ?
  `;

  db.run(sql, [ItemId, Bags, Kgs, Rate, Condition, StatusId, Notes, id], function (err) {
    if (err) {
      return res.json({ success: false, error: err.message });
    }

    // Send back success + updated fields
    res.json({
      success: true,
      updated: {
        OrderItemId: id,
        ItemId,
        Bags,
        Kgs,
        Rate,
        Condition,
        StatusId,
        Notes
      }
    });
  });
});

app.post("/orders/:orderId/items/split/:id", (req, res) => {
  const { id, orderId } = req.params;
  const splitBags = Number(req.body.splitBags);

  if (!Number.isInteger(splitBags) || splitBags <= 0) {
    return res.json({ success: false, error: "Invalid split quantity" });
  }

  // 1️⃣ Get existing item WITH names
  db.get(
    `SELECT 
        oi.*,
        r.RiceType  || ' - ' || b.BrandName as ItemName,
        s.Status AS StatusName
     FROM OrderItem oi
     LEFT JOIN Item i   ON i.ItemId = oi.ItemId
     LEFT JOIN Status s ON s.StatusId = oi.StatusId
     LEFT JOIN Rice r ON r.RiceId = i.RiceId
     LEFT JOIN Brand b ON b.BrandId = i.BrandId
     WHERE oi.OrderItemId = ? AND oi.OrderId = ?`,
    [id, orderId],
    function (err, item) {
      if (err || !item) {
        return res.json({ success: false, error: "Item not found" });
      }

      if (splitBags >= item.Bags) {
        return res.json({ success: false, error: "Split exceeds total bags" });
      }

      const remaining = item.Bags - splitBags;

      // 2️⃣ Update existing row
      db.run(
        "UPDATE OrderItem SET Bags = ? WHERE OrderItemId = ? AND OrderId = ?",
        [remaining, id, orderId],
        function (err) {
          if (err || this.changes === 0) {
            return res.json({ success: false, error: "Update failed" });
          }

          // 3️⃣ Insert new row
          db.run(
            `INSERT INTO OrderItem
             (OrderId, ItemId, Bags, Kgs, Rate, Condition, Notes, StatusId)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              item.OrderId,
              item.ItemId,
              splitBags,
              item.Kgs,
              item.Rate,
              item.Condition,
              item.Notes,
              item.StatusId
            ],
            function (err) {
              if (err) {
                return res.json({ success: false, error: "Insert failed" });
              }

              // ✅ Final response (NOW has names)
              res.json({
                success: true,
                updated: {
                  OrderItemId: id,
                  Bags: remaining
                },
                newItem: {
                  OrderItemId: this.lastID,
                  ItemName: item.ItemName,
                  Bags: splitBags,
                  Kgs: item.Kgs,
                  Rate: item.Rate,
                  Condition: item.Condition,
                  Notes: item.Notes,
                  StatusName: item.StatusName
                }
              });
            }
          );
        }
      );
    }
  );
});

app.post("/orders/:orderId/items/move-to-new-order", (req, res) => {
  const orderId = Number(req.params.orderId);
  const rawItemIds = req.body.itemIds;

  if (!Number.isInteger(orderId) || orderId <= 0 || !Array.isArray(rawItemIds) || rawItemIds.length === 0) {
    return res.status(400).json({ success: false, error: "Select at least one valid order item" });
  }

  const itemIds = rawItemIds.map(Number);
  if (
    itemIds.some((itemId) => !Number.isInteger(itemId) || itemId <= 0) ||
    new Set(itemIds).size !== itemIds.length
  ) {
    return res.status(400).json({ success: false, error: "Invalid order item selection" });
  }

  const placeholders = itemIds.map(() => "?").join(", ");
  db.serialize(() => {
    db.run("BEGIN IMMEDIATE", (beginError) => {
      if (beginError) {
        return res.status(500).json({ success: false, error: "Unable to start order update" });
      }

      const rollback = (status, message) => {
        db.run("ROLLBACK", (rollbackError) => {
          if (rollbackError) console.error("Unable to roll back new order creation:", rollbackError);
          if (!res.headersSent) res.status(status).json({ success: false, error: message });
        });
      };

      db.get(
        "SELECT ShopId, Date FROM Orders WHERE OrderId = ? AND DeliveryDate IS NULL",
        [orderId],
        (orderError, order) => {
          if (orderError) return rollback(500, "Unable to load the existing order");
          if (!order) return rollback(404, "Undelivered order not found");

          db.all(
            `SELECT OrderItemId FROM OrderItem WHERE OrderId = ? AND OrderItemId IN (${placeholders})`,
            [orderId, ...itemIds],
            (itemsError, selectedItems) => {
              if (itemsError) return rollback(500, "Unable to validate selected items");
              if (selectedItems.length !== itemIds.length) {
                return rollback(400, "One or more selected items no longer belong to this order");
              }

              db.run(
                "INSERT INTO Orders (ShopId, Date) VALUES (?, ?)",
                [order.ShopId, order.Date],
                function (insertError) {
                  if (insertError) return rollback(500, "Unable to create the new order");
                  const newOrderId = this.lastID;

                  db.run(
                    `UPDATE OrderItem SET OrderId = ? WHERE OrderId = ? AND OrderItemId IN (${placeholders})`,
                    [newOrderId, orderId, ...itemIds],
                    function (updateError) {
                      if (updateError) return rollback(500, "Unable to move the selected items");
                      if (this.changes !== itemIds.length) {
                        return rollback(409, "The selected items changed before they could be moved");
                      }

                      db.run("COMMIT", (commitError) => {
                        if (commitError) return rollback(500, "Unable to finish creating the new order");
                        res.json({ success: true, orderId: newOrderId, movedItems: itemIds.length });
                      });
                    }
                  );
                }
              );
            }
          );
        }
      );
    });
  });
});


// Delete item
app.post("/orders/:orderId/items/delete/:id", (req, res) => {
  const { id } = req.params;
  db.run("DELETE FROM OrderItem WHERE OrderItemId = ?", [id], function(err){
    if (err) return res.json({ success: false });
    if (this.changes === 0) return res.json({ success: false }); // not found
    res.json({ success: true });
  });
});

// Start server
app.listen(PORT,  "0.0.0.0",  () => {
  console.log(`Server listening on port ${PORT}`);
});
