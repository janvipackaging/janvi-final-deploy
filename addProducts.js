require('dotenv').config();
const mongoose = require('mongoose');
const { Product } = require('./models.js');

// --- Final list of all products (Old + New) ---
const productsToAdd = [
    // --- Your 10 Original Products ---
    { name: 'Clear BOPP Film', slug: 'clear-bopp-film', templateName: 'clear_bopp_film_page', description: 'High-clarity film for general packaging and printing.', features: ['Excellent Transparency', 'Good Printability'] },
    { name: 'CPP Film', slug: 'cpp-film', templateName: 'cpp_film_page', description: 'Cast Polypropylene film known for its softness and high clarity.', features: ['High Gloss', 'Excellent Seal Strength'] },
    { name: 'HM Film', slug: 'hm-film', templateName: 'hm_film_page', description: 'High Molecular weight High-Density Polyethylene film.', features: ['High Strength', 'Lightweight'] },
    { name: 'HST BOPP Film', slug: 'hst-bopp-film', templateName: 'hst_bopp_film_page', description: 'Heat Sealable Treated BOPP film for high-speed packaging.', features: ['Low Sealing Temperature', 'Strong Seals'] },
    { name: 'LDPE Film', slug: 'ldpe-film', templateName: 'ldpe_film_page', description: 'Low-Density Polyethylene film offering flexibility and toughness.', features: ['High Flexibility', 'Waterproof'] },
    { name: 'Metallized BOPP Film', slug: 'metallized-bopp-film', templateName: 'metallized_bopp_film_page', description: 'Offers superior barrier properties for extended shelf life.', features: ['Excellent Gas & Moisture Barrier', 'Reflective Appearance'] },
    { name: 'Pearlised BOPP Film', slug: 'pearlised-bopp-film', templateName: 'pearlised_bopp_film_page', description: 'Opaque, high-gloss film for wrapping chocolates and soaps.', features: ['High Gloss Pearly Finish', 'Low Density'] },
    { name: 'Polyester Film', slug: 'polyester-film', templateName: 'polyester_film_page', description: 'Durable and versatile Polyester films (PET films).', features: ['High Thermal Stability', 'Excellent Barrier Properties'] },
    { name: 'Label Grade BOPP Film', slug: 'label-grade-bopp-film', templateName: 'label_grade_bopp_film_page', description: 'Engineered for high-quality, durable labels.', features: ['High Stiffness', 'Excellent Print Reception'] },
    { name: 'Textile & Tape Grade BOPP', slug: 'textile-tape-grade-bopp', description: 'High-strength films for garment packaging and tapes.', features: ['High Tensile Strength', 'Puncture Resistant'] },

    // --- Your 39 Additional Products (using dynamic product_page template) ---
    { name: '100ml Aluminium Container Lid', slug: '100_ml_aluminium_container_lid', templateName: 'product_page', description: 'High-quality lid for 100ml aluminium containers.', features: ['Durable', 'Leak Resistant'] },
    { name: '1000ml Aluminium Container Lid', slug: '1000_ml_aluminium_container_lid', templateName: 'product_page', description: 'High-quality lid for 1000ml aluminium containers.', features: ['Durable', 'Leak Resistant'] },
    { name: '110ml Aluminium Container Lid', slug: '110_ml_aluminium_container_lid', templateName: 'product_page', description: 'High-quality lid for 110ml aluminium containers.', features: ['Durable', 'Leak Resistant'] },
    { name: '250ml Aluminium Container Lid', slug: '250_ml_aluminium_container_lid', templateName: 'product_page', description: 'High-quality lid for 250ml aluminium containers.', features: ['Durable', 'Leak Resistant'] },
    { name: '300ml Round Aluminium Container Lid', slug: '300_ML_Round_aluminium_container_lid', templateName: 'product_page', description: 'High-quality lid for 300ml round aluminium containers.', features: ['Durable', 'Leak Resistant'] },
    { name: '450ml Aluminium Container Lid', slug: '450_ml_aluminium_container_lid', templateName: 'product_page', description: 'High-quality lid for 450ml aluminium containers.', features: ['Durable', 'Leak Resistant'] },
    { name: '600ml Aluminium Container Lid', slug: '600_ml_aluminium_container_lid', templateName: 'product_page', description: 'High-quality lid for 600ml aluminium containers.', features: ['Durable', 'Leak Resistant'] },
    { name: '660ml Aluminium Container Lid', slug: '660_ml_aluminium_container_lid', templateName: 'product_page', description: 'High-quality lid for 660ml aluminium containers.', features: ['Durable', 'Leak Resistant'] },
    { name: '750ml Aluminium Container Lid', slug: '750_ml_aluminium_container_lid', templateName: 'product_page', description: 'High-quality lid for 750ml aluminium containers.', features: ['Durable', 'Leak Resistant'] },
    { name: 'Aluminum Container Lid', slug: 'aluminum_container_lid', templateName: 'product_page', description: 'High-quality general purpose aluminum container lids.', features: ['Durable', 'Leak Resistant'] },
    { name: 'Bleached Kraft Paper', slug: 'bleached_kraft_paper', templateName: 'product_page', description: 'Clean, white, and strong paper for various packaging needs.', features: ['High Strength', 'Food Grade'] },
    { name: 'Brown Board', slug: 'brown_board', templateName: 'product_page', description: 'Durable brown board for boxes and industrial packaging.', features: ['Recyclable', 'High Stiffness'] },
    { name: "Brown Butter Paper", slug: 'brown_butter_paper', templateName: 'product_page', description: 'Grease-resistant brown paper for food wrapping and baking.', features: ['Non-stick', 'Greaseproof'] },
    { name: 'Butter Paper', slug: 'butter_paper', templateName: 'product_page', description: 'Classic grease-resistant paper for food wrapping and baking.', features: ['Non-stick', 'Greaseproof'] },
    { name: 'C1S Paper', slug: 'c1s_paper', templateName: 'product_page', description: 'Coated One Side paper, ideal for high-quality printing and labels.', features: ['High-Gloss Finish', 'Excellent Printability'] },
    { name: 'C2S Gloss Paper', slug: 'c2s_gloss_paper', templateName: 'product_page', description: 'Coated Two Sides paper with a high-gloss finish for brochures and magazines.', features: ['High-Gloss', 'Vibrant Color Reproduction'] },
    { name: 'C2S Matte Paper', slug: 'c2s_matte_paper', templateName: 'product_page', description: 'Coated Two Sides paper with a non-glossy matte finish.', features: ['Non-Glare', 'Premium Feel'] },
    { name: 'Clay Coated Brown Board', slug: 'clay_coated_brown_board', templateName: 'product_page', description: 'Brown board with a clay coating for improved printability.', features: ['Smooth Surface', 'High Strength'] },
    { name: 'Colour Paper', slug: 'colour_paper', templateName: 'product_page', description: 'Vibrant colored paper for crafts, presentations, and flyers.', features: ['Wide Color Range', 'Multipurpose'] },
    { name: 'Customized Butter Paper', slug: 'Customized_Butter_Paper', templateName: 'product_page', description: 'Branded and custom-sized butter paper for your business.', features: ['Custom Printing', 'Food Safe'] },
    { name: 'FBB Paper', slug: 'fbb_paper', templateName: 'product_page', description: 'Folding Box Board (FBB) for high-quality product packaging.', features: ['High Stiffness', 'Excellent Foldability'] },
    { name: 'Hard White Offset Paper', slug: 'hard_white_offset_paper', templateName: 'product_page', description: 'Premium white paper for offset printing, books, and stationery.', features: ['High Brightness', 'Excellent Ink Holdout'] },
    { name: 'Kraft Paper', slug: 'kraft_paper', templateName: 'product_page', description: 'Strong, durable, and eco-friendly paper for wrapping and bags.', features: ['High Strength', 'Recyclable'] },
    { name: 'Newsprint Prime Rolls', slug: 'newsprint_prime_rolls', templateName: 'product_page', description: 'High-quality newsprint rolls for printing and void fill.', features: ['Lightweight', 'Cost-Effective'] },
    { name: 'Paper Bag Papers', slug: 'paper_bag_papers', templateName: 'product_page', description: 'Durable paper specifically designed for making paper bags.', features: ['High Tear Resistance', 'Printable'] },
    { name: 'Plastic Butter Paper', slug: 'Plastic_Butter_Paper', templateName: 'product_page', description: 'Butter paper with a plastic coating for extra moisture barrier.', features: ['Waterproof', 'Greaseproof'] },
    { name: 'Premium Brown Board', slug: 'premium_brown_board', templateName: 'product_page', description: 'High-grade brown board for luxury and heavy-duty packaging.', features: ['High Rigidity', 'Premium Finish'] },
    { name: 'Printed Butter Paper', slug: 'printed_butter_paper', templateName: 'product_page', description: 'Custom-printed butter paper to enhance your brand.', features: ['Food-Safe Inks', 'Greaseproof'] },
    { name: 'Sack Kraft Board', slug: 'sack_kraft_board', templateName: 'product_page', description: 'Heavy-duty kraft board for industrial sacks and bags.', features: ['Extreme Strength', 'Puncture Resistant'] },
    { name: 'SBS Rolls', slug: 'sbs_rolls', templateName: 'product_page', description: 'Solid Bleached Sulfate (SBS) rolls for premium packaging.', features: ['Bright White', 'High-Quality Printing Surface'] },
    { name: 'Semi Chemical Fluting', slug: 'semi_chemical_fluting', templateName: 'product_page', description: 'Paper used as the corrugated medium in cardboard boxes.', features: ['High Rigidity', 'Crush Resistant'] },
    { name: 'Silver White Butter Paper', slug: 'Silver_White_Butter_Paper', templateName: 'product_page', description: 'Premium white butter paper, often with a silver sheen.', features: ['Greaseproof', 'Elegant Appearance'] },
    { name: 'Virgin Kraft Liner Board', slug: 'virgin_kraft_liner_board', templateName: 'product_page', description: 'Top-quality, 100% virgin fiber liner board for corrugated boxes.', features: ['Maximum Strength', 'Moisture Resistant'] },
    { name: 'Virgin Kraft Paper', slug: 'virgin_kraft_paper', templateName: 'product_page', description: 'Pure, 100% virgin kraft paper for high-strength applications.', features: ['FDA Approved', 'Superior Tear Resistance'] },
    { name: 'White Brown Board', slug: 'white_brown_board', templateName: 'product_page', description: 'Brown board with a white top layer for better printing.', features: ['Printable Surface', 'Strong Core'] },
    { name: 'White Butter Paper', slug: 'white_butter_paper', templateName: 'product_page', description: 'Classic white grease-resistant paper for food wrapping and baking.', features: ['Non-stick', 'Greaseproof'] },
    { name: 'White Cup Stock', slug: 'white_cup_stock', templateName: 'product_page', description: 'Specialized paperboard for making paper cups.', features: ['Food Grade', 'Liquid Resistant'] },
    { name: 'White Top Liner', slug: 'white_top_liner', templateName: 'product_page', description: 'Liner board with a white top surface for high-impact graphics.', features: ['Excellent Printability', 'High Strength'] }
];

async function updateProducts() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log("Database connected successfully.");

        console.log("Deleting all old products...");
        await Product.deleteMany({});
        console.log("Old products deleted.");

        const result = await Product.insertMany(productsToAdd);
        console.log(`Successfully added ${result.length} final products.`);

    } catch (error) {
        console.error("Error updating products:", error);
    } finally {
        await mongoose.disconnect();
        console.log("Database disconnected.");
    }
}

updateProducts();

