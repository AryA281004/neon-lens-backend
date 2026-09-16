export const validateRequest = (schema) => (req, res, next) => {
  try {
    // Ensure req.body exists
    if (!req.body || typeof req.body !== 'object') {
      console.error("❌ Request body missing:", req.body);
      return res.status(400).json({
        message: "Request body is missing or invalid",
        field: "body",
      });
    }

    const result = schema.safeParse(req.body);

    if (!result.success) {
      // Zod errors are in result.error.issues
      const allErrors = result.error?.issues || [];
      console.error("❌ Validation failed - ALL ERRORS:", JSON.stringify(allErrors, null, 2));
      console.error("❌ Request body received:", JSON.stringify(req.body, null, 2));
      
      const firstError = allErrors?.[0];
    
      
      return res.status(400).json({
        message: firstError?.message || "Validation failed",
        field: firstError?.path?.[0] || "unknown",
        allErrors: allErrors
      });
    }

    // ✅ Replace req.body with validated data
    req.body = result.data;

    next();
  } catch (error) {
    console.error("❌ Validation middleware error:", error);
    res.status(500).json({
      message: "Internal validation error",
    });
  }
};