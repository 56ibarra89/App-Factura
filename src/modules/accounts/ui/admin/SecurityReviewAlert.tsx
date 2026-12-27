import { Alert, AlertTitle, Box, Typography } from "@mui/material";

export function SecurityReviewAlert({ notices }: { notices: string[] }) {
  if (notices.length === 0) return null;
  return (
    <Alert severity="warning" sx={{ mt: 1 }}>
      <AlertTitle>Seguridad por mejorar</AlertTitle>
      <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
        {notices.map((notice) => (
          <Typography key={notice} component="li" variant="body2">
            {notice}
          </Typography>
        ))}
      </Box>
    </Alert>
  );
}
