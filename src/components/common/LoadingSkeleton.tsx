import {
  Box,
  Card,
  CardContent,
  List,
  ListItem,
  ListItemText,
  Paper,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from "@mui/material";
import type React from "react";

interface TableSkeletonProps {
  columns?: number;
  rows?: number;
}

export function TableSkeleton({
  rows = 5,
  columns = 4,
}: TableSkeletonProps): React.ReactElement {
  return (
    <TableContainer component={Paper}>
      <Table>
        <TableHead>
          <TableRow>
            {Array.from({ length: columns }).map((_, i) => (
              <TableCell key={`header-${i}`}>
                <Skeleton
                  variant="text"
                  width={`${60 + Math.random() * 30}%`}
                />
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {Array.from({ length: rows }).map((_, rowIdx) => (
            <TableRow key={`row-${rowIdx}`}>
              {Array.from({ length: columns }).map((_, colIdx) => (
                <TableCell key={`cell-${rowIdx}-${colIdx}`}>
                  <Skeleton
                    variant="text"
                    width={`${40 + Math.random() * 50}%`}
                  />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

interface CardSkeletonProps {
  count?: number;
}

export function CardSkeleton({
  count = 3,
}: CardSkeletonProps): React.ReactElement {
  return (
    <Box display="flex" flexWrap="wrap" gap={2}>
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} sx={{ minWidth: 275, flex: 1 }}>
          <CardContent>
            <Skeleton height={32} sx={{ mb: 1 }} variant="text" width="60%" />
            <Skeleton sx={{ mb: 2 }} variant="text" width="40%" />
            <Skeleton height={100} sx={{ mb: 1 }} variant="rectangular" />
            <Skeleton variant="text" width="80%" />
            <Skeleton variant="text" width="50%" />
          </CardContent>
        </Card>
      ))}
    </Box>
  );
}

interface ListSkeletonProps {
  items?: number;
}

export function ListSkeleton({
  items = 5,
}: ListSkeletonProps): React.ReactElement {
  return (
    <List>
      {Array.from({ length: items }).map((_, i) => (
        <ListItem divider key={i}>
          <ListItemText
            primary={<Skeleton variant="text" width="60%" />}
            secondary={<Skeleton variant="text" width="40%" />}
          />
        </ListItem>
      ))}
    </List>
  );
}

export function PageSkeleton(): React.ReactElement {
  return (
    <Box p={3}>
      <Skeleton height={48} sx={{ mb: 2 }} variant="text" width="30%" />
      <Skeleton sx={{ mb: 4 }} variant="text" width="60%" />
      <CardSkeleton count={3} />
      <Box sx={{ mt: 4 }}>
        <TableSkeleton columns={5} rows={5} />
      </Box>
    </Box>
  );
}

export default { TableSkeleton, CardSkeleton, ListSkeleton, PageSkeleton };
