import { PrismaClient } from "@prisma/client";
import Decimal from "decimal.js";

const prisma = new PrismaClient();

async function main() {
    console.log("Resetting database for Section 5 Benchmark Seed...");

    // Clean tables in reverse dependency order so seed is idempotent
    await prisma.auditLog.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.dispatch.deleteMany();
    await prisma.invoiceLine.deleteMany();
    await prisma.invoice.deleteMany();
    await prisma.salesOrderLine.deleteMany();
    await prisma.salesOrder.deleteMany();
    await prisma.productionOverhead.deleteMany();
    await prisma.productionConsumption.deleteMany();
    await prisma.productionRun.deleteMany();
    await prisma.stockLedger.deleteMany();
    await prisma.purchaseLine.deleteMany();
    await prisma.purchase.deleteMany();
    await prisma.skuPackagingLine.deleteMany();
    await prisma.recipeLine.deleteMany();
    await prisma.item.deleteMany();
    await prisma.recipe.deleteMany();
    await prisma.customer.deleteMany();
    await prisma.supplier.deleteMany();
    await prisma.user.deleteMany();

    // 1. Seed Users (6 accounts covering all roles + Salesman A & B from Section 5)
    const [salesmanA, salesmanB, admin, prodSupervisor, auditor, owner] =
        await Promise.all([
            prisma.user.create({
                data: {
                    fullName: "Salesman A (Karthik)",
                    email: "salesman.a@factory.local",
                    passwordHash: "demo123",
                    role: "SALESMAN",
                },
            }),
            prisma.user.create({
                data: {
                    fullName: "Salesman B (Priya)",
                    email: "salesman.b@factory.local",
                    passwordHash: "demo123",
                    role: "SALESMAN",
                },
            }),
            prisma.user.create({
                data: {
                    fullName: "Factory Admin (Suresh)",
                    email: "admin@factory.local",
                    passwordHash: "demo123",
                    role: "ADMIN",
                },
            }),
            prisma.user.create({
                data: {
                    fullName: "Production Supervisor (Meena)",
                    email: "prod@factory.local",
                    passwordHash: "demo123",
                    role: "PRODUCTION",
                },
            }),
            prisma.user.create({
                data: {
                    fullName: "External Auditor (CA Ramesh)",
                    email: "auditor@factory.local",
                    passwordHash: "demo123",
                    role: "AUDITOR",
                },
            }),
            prisma.user.create({
                data: {
                    fullName: "Factory Owner (Anand)",
                    email: "owner@factory.local",
                    passwordHash: "demo123",
                    role: "OWNER",
                },
            }),
        ]);

    // 2. Seed Supplier & Section 5 Customers
    await prisma.supplier.create({
        data: {
            name: "Cauvery Agro Flour & Oil Mills",
            gstin: "33AABCC1234F1Z5",
            stateCode: "33",
            phone: "+91-98420-11223",
        },
    });

    await prisma.customer.createMany({
        data: [
            {
                name: "Retailer A (Trichy Supermart)",
                customerType: "RETAILER",
                gstin: "33AAECR5678M1Z2",
                stateCode: "33",
                stateName: "Tamil Nadu",
                billingAddress: "14, NSB Road, Tiruchirappalli, Tamil Nadu 620002",
                assignedSalesman: salesmanA.id,
            },
            {
                name: "Distributor B (Bengaluru Foods)",
                customerType: "DISTRIBUTOR",
                gstin: "29AABCD9012K1Z9",
                stateCode: "29",
                stateName: "Karnataka",
                billingAddress: "88, Yeshwanthpur APMC Yard, Bengaluru, Karnataka 560022",
                assignedSalesman: salesmanB.id,
            },
        ],
    });

    // 3. Seed Raw Materials & Packaging Items
    // Note: weightedAvgCostPaise is stored per 1 base_uom (G, ML, or PCS)
    const flour = await prisma.item.create({
        data: {
            skuCode: "RM-FLOUR",
            name: "Rice & Besan Flour Mix",
            itemType: "RAW_MATERIAL",
            baseUom: "G",
            displayUom: "kg",
            uomToBaseFactor: new Decimal(1000),
            weightedAvgCostPaise: new Decimal("4.2000"), // ₹42/kg = 4.2 paise/g
            reorderLevelBase: new Decimal(50000), // 50 kg alert threshold
        },
    });

    const oil = await prisma.item.create({
        data: {
            skuCode: "RM-OIL",
            name: "Refined Cooking Oil",
            itemType: "RAW_MATERIAL",
            baseUom: "ML",
            displayUom: "L",
            uomToBaseFactor: new Decimal(1000),
            weightedAvgCostPaise: new Decimal("14.0000"), // ₹140/L = 14 paise/ml
            reorderLevelBase: new Decimal(15000), // 15 L alert threshold
        },
    });

    const spiceMix = await prisma.item.create({
        data: {
            skuCode: "RM-SPICE",
            name: "Salt and Spice Mix",
            itemType: "RAW_MATERIAL",
            baseUom: "G",
            displayUom: "kg",
            uomToBaseFactor: new Decimal(1000),
            weightedAvgCostPaise: new Decimal("20.0000"), // ₹200/kg = 20 paise/g
            reorderLevelBase: new Decimal(2000), // 2 kg alert threshold
        },
    });

    const pouch200g = await prisma.item.create({
        data: {
            skuCode: "PKG-POUCH-200",
            name: "200 g Printed Pouch",
            itemType: "PACKAGING",
            baseUom: "PCS",
            displayUom: "piece",
            uomToBaseFactor: new Decimal(1),
            weightedAvgCostPaise: new Decimal("250.0000"), // ₹2.50/piece
            reorderLevelBase: new Decimal(200),
        },
    });

    const carton20 = await prisma.item.create({
        data: {
            skuCode: "PKG-CARTON-20",
            name: "Master Carton (20 packets)",
            itemType: "PACKAGING",
            baseUom: "PCS",
            displayUom: "piece",
            uomToBaseFactor: new Decimal(1),
            weightedAvgCostPaise: new Decimal("1500.0000"), // ₹15.00/piece
            reorderLevelBase: new Decimal(15),
        },
    });

    // 4. Seed Murukku Base Recipe & Murukku 200 g Finished SKU
    const murukkuRecipe = await prisma.recipe.create({
        data: {
            name: "Traditional Murukku Base",
            standardBatchYieldG: new Decimal(40000), // 40 kg = 200 packets of 200g
            varianceToleranceBps: 300, // 3.00% tolerance
            notes: "1 standard batch yields 40 kg finished murukku (200 x 200g packets).",
            recipeLines: {
                create: [
                    { rawItemId: flour.id, stdQtyBase: new Decimal(40000) }, // 40 kg
                    { rawItemId: oil.id, stdQtyBase: new Decimal(10000) }, // 10 L
                    { rawItemId: spiceMix.id, stdQtyBase: new Decimal(1200) }, // 1.2 kg
                ],
            },
        },
    });

    const murukku200g = await prisma.item.create({
        data: {
            skuCode: "FG-MUR-200",
            name: "Murukku 200 g",
            itemType: "FINISHED_GOOD",
            baseUom: "PCS",
            displayUom: "packet",
            uomToBaseFactor: new Decimal(1),
            weightedAvgCostPaise: new Decimal("1985.0000"), // Standard BOM cost ₹19.85/pkt
            reorderLevelBase: new Decimal(50),
            recipeId: murukkuRecipe.id,
            netWeightG: new Decimal(200),
            sellingPricePaise: 5000n, // ₹50.00 before tax
            hsnCode: "21069099",
            gstRateBps: 500, // 5.00% GST
            finishedPackaging: {
                create: [
                    {
                        packagingItemId: pouch200g.id,
                        qtyPerPacketBase: new Decimal("1.000000"), // 200 pouches / 200 packets
                    },
                    {
                        packagingItemId: carton20.id,
                        qtyPerPacketBase: new Decimal("0.050000"), // 10 cartons / 200 packets
                    },
                ],
            },
        },
    });

    // 5. Post Section 5 Opening Stock Balances to StockLedger
    await prisma.stockLedger.createMany({
        data: [
            {
                itemId: flour.id,
                movementType: "OPENING_BALANCE",
                qtyDeltaBase: new Decimal(100000), // 100 kg
                unitCostPaise: new Decimal("4.2000"),
                totalValuePaise: 420000n, // ₹4,200.00
                sourceType: "OPENING",
                sourceId: 0n,
                batchCode: "OP-FLR-01",
                createdBy: admin.id,
            },
            {
                itemId: oil.id,
                movementType: "OPENING_BALANCE",
                qtyDeltaBase: new Decimal(30000), // 30 L
                unitCostPaise: new Decimal("14.0000"),
                totalValuePaise: 420000n, // ₹4,200.00
                sourceType: "OPENING",
                sourceId: 0n,
                batchCode: "OP-OIL-01",
                createdBy: admin.id,
            },
            {
                itemId: spiceMix.id,
                movementType: "OPENING_BALANCE",
                qtyDeltaBase: new Decimal(5000), // 5 kg
                unitCostPaise: new Decimal("20.0000"),
                totalValuePaise: 100000n, // ₹1,000.00
                sourceType: "OPENING",
                sourceId: 0n,
                batchCode: "OP-SPC-01",
                createdBy: admin.id,
            },
            {
                itemId: pouch200g.id,
                movementType: "OPENING_BALANCE",
                qtyDeltaBase: new Decimal(500), // 500 pieces
                unitCostPaise: new Decimal("250.0000"),
                totalValuePaise: 125000n, // ₹1,250.00
                sourceType: "OPENING",
                sourceId: 0n,
                createdBy: admin.id,
            },
            {
                itemId: carton20.id,
                movementType: "OPENING_BALANCE",
                qtyDeltaBase: new Decimal(30), // 30 pieces
                unitCostPaise: new Decimal("1500.0000"),
                totalValuePaise: 45000n, // ₹450.00
                sourceType: "OPENING",
                sourceId: 0n,
                createdBy: admin.id,
            },
            {
                itemId: murukku200g.id,
                movementType: "OPENING_BALANCE",
                qtyDeltaBase: new Decimal(50), // 50 packets
                unitCostPaise: new Decimal("1985.0000"),
                totalValuePaise: 99250n, // ₹992.50
                sourceType: "OPENING",
                sourceId: 0n,
                batchCode: "OP-MUR-01",
                createdBy: prodSupervisor.id,
            },
        ],
    });

    console.log("Seed complete! Users, Murukku 200g BOM, and Opening Stock Ledger loaded.");
    console.log({
        users: [
            salesmanA.email,
            salesmanB.email,
            admin.email,
            prodSupervisor.email,
            auditor.email,
            owner.email,
        ],
    });
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });