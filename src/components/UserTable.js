import { useContext, useMemo } from 'react';
import { Link } from 'react-router-dom';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { LaunchRounded } from '@mui/icons-material';
import { AuthContext } from './Authentication/AuthProvider';
import { legacyListToRecords } from '../lib/legacyTransactions';
import { balancesForUser } from '../lib/balances';
import { formatINR } from '../lib/money';
import { nameOf } from '../services/users';

// Balance with each person you share transactions with. The numbers are
// worked out from the transactions on every render and never written back
// into the `users` prop, so a re-render can't count anything twice (bug 3).
function UserTable({ users, transactions }) {
    const { user } = useContext(AuthContext);

    const rows = useMemo(() => {
        const { perPerson } = balancesForUser(legacyListToRecords(transactions), user.uid);
        const people = new Set();
        transactions.forEach((tx) => {
            (tx.data.involved || []).forEach((id) => people.add(id));
            if (tx.data.paidBy) people.add(tx.data.paidBy);
        });
        people.delete(user.uid);
        return Array.from(people)
            .map((id) => ({ id, name: nameOf(users, id), amount: perPerson[id] || 0 }))
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [users, transactions, user]);

    if (rows.length === 0) {
        return <Typography sx={{ m: 2 }}>No shared expenses yet.</Typography>;
    }

    return (
        <TableContainer>
            <Table>
                <TableHead>
                    <TableRow>
                        <TableCell>Name</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell align="right">Amount</TableCell>
                        <TableCell>Details</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {rows.map((row) => (
                        <TableRow key={row.id}>
                            <TableCell>{row.name}</TableCell>
                            <TableCell>
                                {row.amount > 0 && <Chip size="small" color="success" label="Owes you" />}
                                {row.amount < 0 && <Chip size="small" color="error" label="You owe" />}
                                {row.amount === 0 && <Chip size="small" label="Settled up" />}
                            </TableCell>
                            <TableCell align="right">
                                <Typography
                                    fontWeight="bold"
                                    color={row.amount > 0 ? 'success.main' : row.amount < 0 ? 'error.main' : 'text.secondary'}
                                >
                                    {formatINR(Math.abs(row.amount))}
                                </Typography>
                            </TableCell>
                            <TableCell>
                                <Button
                                    component={Link}
                                    to={`/transaction/user/${row.id}`}
                                    variant="contained"
                                    size="small"
                                    endIcon={<LaunchRounded />}
                                >
                                    Details
                                </Button>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

export default UserTable;
