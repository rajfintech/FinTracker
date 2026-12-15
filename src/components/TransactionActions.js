import { useContext, useMemo, useState } from 'react';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormGroup from '@mui/material/FormGroup';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import DeleteIcon from '@mui/icons-material/Delete';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import { AuthContext } from './Authentication/AuthProvider';
import { owersOf, settledUids, sharesOf } from '../lib/legacyTransactions';
import { formatINR } from '../lib/money';
import { nameOf } from '../services/users';
import { settleShares, softDeleteTransaction } from '../services/transactions';

/** "settled", "pending", or "1 of 3 paid" for a part-settled transaction. */
export function settleStatusLabel(data) {
    if (data.status === 'settled') return 'settled';
    const owers = owersOf(data);
    const paid = settledUids(data).length;
    return paid > 0 ? `${paid} of ${owers.length} paid` : 'pending';
}

// Actions on one old transaction:
// - Remove: any participant can hide it. It stays in Firestore with
//   `deleted: true` and can be restored; nothing is erased.
// - Mark paid: the payer records which people have paid their share, one or
//   several at a time (bug 5). The transaction is settled once all have paid.
function TransactionActions({ transaction, users, onChanged, onMessage }) {
    const { user } = useContext(AuthContext);
    const { data } = transaction;
    const [confirmRemove, setConfirmRemove] = useState(false);
    const [settleOpen, setSettleOpen] = useState(false);
    const [picked, setPicked] = useState([]);
    const [busy, setBusy] = useState(false);

    const shares = useMemo(() => {
        try {
            return sharesOf(data);
        } catch (e) {
            return {};
        }
    }, [data]);
    const alreadyPaid = settledUids(data);
    const unpaid = owersOf(data).filter((uid) => !alreadyPaid.includes(uid));
    const canSettle = data.paidBy === user.uid && data.status !== 'settled' && unpaid.length > 0;

    const notify = (text, severity) => onMessage && onMessage(text, severity);

    const remove = () => {
        setBusy(true);
        softDeleteTransaction(transaction.id, user.uid)
            .then(() => {
                notify('Transaction removed', 'success');
                onChanged && onChanged();
            })
            .catch((error) => {
                console.error('Error removing transaction: ', error);
                notify('Could not remove the transaction', 'error');
            })
            .finally(() => {
                setBusy(false);
                setConfirmRemove(false);
            });
    };

    const openSettle = () => {
        setPicked([]);
        setSettleOpen(true);
    };

    const toggle = (uid) => {
        setPicked((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));
    };

    const settle = () => {
        setBusy(true);
        settleShares(transaction, picked)
            .then(() => {
                notify('Payment recorded', 'success');
                onChanged && onChanged();
            })
            .catch((error) => {
                console.error('Error recording payment: ', error);
                notify('Could not record the payment', 'error');
            })
            .finally(() => {
                setBusy(false);
                setSettleOpen(false);
            });
    };

    return (
        <Stack direction="row" spacing={1}>
            <Tooltip title="Remove">
                <IconButton color="error" aria-label="Remove transaction" onClick={() => setConfirmRemove(true)}>
                    <DeleteIcon />
                </IconButton>
            </Tooltip>
            {canSettle && (
                <Tooltip title="Mark shares as paid">
                    <IconButton color="success" aria-label="Mark shares as paid" onClick={openSettle}>
                        <CheckCircleOutlineRoundedIcon />
                    </IconButton>
                </Tooltip>
            )}

            <Dialog open={confirmRemove} onClose={() => setConfirmRemove(false)}>
                <DialogTitle>Remove "{data.title}"?</DialogTitle>
                <DialogContent>
                    <DialogContentText>
                        It will no longer count in anyone's balance. The record is kept, so it can be restored later.
                    </DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setConfirmRemove(false)}>Cancel</Button>
                    <Button color="error" variant="contained" disabled={busy} onClick={remove}>Remove</Button>
                </DialogActions>
            </Dialog>

            <Dialog open={settleOpen} onClose={() => setSettleOpen(false)}>
                <DialogTitle>Who has paid you for "{data.title}"?</DialogTitle>
                <DialogContent>
                    <FormGroup>
                        {unpaid.map((uid) => (
                            <FormControlLabel
                                key={uid}
                                control={<Checkbox checked={picked.includes(uid)} onChange={() => toggle(uid)} />}
                                label={`${nameOf(users, uid)}: ${formatINR(shares[uid] || 0)}`}
                            />
                        ))}
                    </FormGroup>
                    {alreadyPaid.length > 0 && (
                        <DialogContentText sx={{ mt: 1 }}>
                            Already paid: {alreadyPaid.map((uid) => nameOf(users, uid)).join(', ')}
                        </DialogContentText>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setPicked(unpaid)}>Select all</Button>
                    <Button onClick={() => setSettleOpen(false)}>Cancel</Button>
                    <Button variant="contained" color="success" disabled={busy || picked.length === 0} onClick={settle}>
                        Mark paid
                    </Button>
                </DialogActions>
            </Dialog>
        </Stack>
    );
}

export default TransactionActions;
